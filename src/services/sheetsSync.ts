/*
================================================================================
Google Apps Script Web App Setup (see root Code.gs for full backend script)
================================================================================
1. Create a new Google Sheet for the English HSK 3.0 Level 1 course.
2. Open Extensions > Apps Script, paste the contents of Code.gs, and save.
3. Click Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
4. Copy the Web App URL into `src/config/appConfig.ts` (`DEFAULT_SHEETS_WEB_APP_URL`)
   or set `VITE_SHEETS_WEB_APP_URL` in your environment variables, and mirror it
   inside `public/teacher-dashboard.html`.
================================================================================
*/

import { COURSE_CONFIG, GOOGLE_SCRIPT_WEB_APP_URL, STORAGE_KEYS } from '../config/appConfig';
import { ALLOWED_STUDENTS, authenticateStudent } from '../data/students';
import {
  AnalyticsExamLogEntry,
  AnalyticsLogBatchPayload,
  AnalyticsResultLogEntry,
  AnalyticsWrongLogEntry,
  BroadcastStyle,
  ChapterData,
  ChapterExamResult,
  FinalExamResult,
  SheetsSyncPayload,
  Student,
  TeacherBroadcast,
  UnlockedAccess,
} from '../types';
import {
  createDefaultFreeTrialAccess,
  evaluateDeviceBinding,
  getOrCreateClientDeviceId,
  MAX_BOUND_DEVICES,
  parseBoundDeviceIds,
  parseUnlockedAccess,
  serializeBoundDeviceIds,
  signLocalRegistryRecord,
  validateStudentRegistration,
  verifyLocalRegistryRecord,
} from '../utils/accessControl';

export { GOOGLE_SCRIPT_WEB_APP_URL };

const LOCAL_SYNC_BACKUP_KEY = STORAGE_KEYS.SHEETS_SYNC_BACKUP;
const STUDENT_PROGRESS_PREFIX = STORAGE_KEYS.PROGRESS_PREFIX;
export const TEACHER_URL_STORAGE_KEY = STORAGE_KEYS.TEACHER_SHEETS_URL;
const LOCAL_REGISTERED_STUDENTS_KEY = STORAGE_KEYS.REGISTERED_STUDENTS;
const PORTAL_SETTINGS_LOCAL_KEY = STORAGE_KEYS.PORTAL_SETTINGS;
const ANALYTICS_RETRY_QUEUE_KEY = STORAGE_KEYS.ANALYTICS_RETRY_QUEUE;
const MAX_RETRY_QUEUE_ITEMS = 150;
const TOTAL_CHAPTERS = COURSE_CONFIG.totalChapters;

// Automatically sync the configured Web App URL into localStorage for alignment with the Teacher Dashboard
if (typeof window !== 'undefined' && GOOGLE_SCRIPT_WEB_APP_URL.trim()) {
  try {
    localStorage.setItem(TEACHER_URL_STORAGE_KEY, GOOGLE_SCRIPT_WEB_APP_URL.trim());
  } catch {
    // Ignore localStorage errors
  }
}

export interface ChapterBreakdownEntry {
  chapterId: number;
  solved: number;
  correct: number;
  wrong: number;
}

export interface EnrichedSheetsSyncPayload extends SheetsSyncPayload {
  chaptersBreakdown: string;
  hskMockResults: string;
  hskPatternStats: string;
  deviceId?: string;
  device?: string;
}

export interface SyncResult {
  syncedRemotely: boolean;
  savedLocally: boolean;
  timestamp: string;
}

function normalizeCredential(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeCodeCompact(value: string): string {
  return value.trim().replace(/\s+/g, '').toLowerCase();
}

export function getConfiguredSheetsUrl(): string {
  const configured = GOOGLE_SCRIPT_WEB_APP_URL.trim();
  if (configured) return configured;

  try {
    const saved = localStorage.getItem(TEACHER_URL_STORAGE_KEY);
    return saved ? saved.trim() : '';
  } catch {
    return '';
  }
}

function registerDynamicStudentInMemory(student: Student): void {
  const normId = normalizeCredential(student.id);
  const normName = normalizeCredential(student.name);
  const normCode = normalizeCodeCompact(student.code);

  const existingIdx = ALLOWED_STUDENTS.findIndex(
    (s) =>
      normalizeCredential(s.id) === normId ||
      (normalizeCredential(s.name) === normName && normalizeCodeCompact(s.code) === normCode)
  );
  if (existingIdx === -1) {
    ALLOWED_STUDENTS.push(student);
  } else {
    ALLOWED_STUDENTS[existingIdx] = {
      ...ALLOWED_STUDENTS[existingIdx],
      ...student,
    };
  }
}

export const DEVICE_LOCKED_WARNING =
  `This access code has reached the maximum limit of ${MAX_BOUND_DEVICES} bound devices. Please contact your instructor to reset your device bindings if you switched devices.`;
export const DEVICE_LOCKED_WARNING_AR = DEVICE_LOCKED_WARNING;

export const ACCOUNT_BANNED_WARNING =
  'This student account is currently suspended or deactivated. Please contact your instructor.';

export type StudentVerificationResult =
  | { status: 'ok'; student: Student }
  | { status: 'device_locked'; message: string }
  | { status: 'banned'; message: string }
  | { status: 'not_found' };

export interface StudentSheetSessionState {
  unlockedAccess: UnlockedAccess;
  boundDeviceId: string;
  status?: string;
  banned?: boolean;
  deviceLocked?: boolean;
}

export interface PortalSettings {
  selfRegistrationEnabled: boolean;
  updatedAt?: string;
}

export type StudentRegistrationResult =
  | { status: 'ok'; student: Student; syncedRemotely: boolean }
  | { status: 'duplicate'; message: string }
  | { status: 'disabled'; message: string }
  | { status: 'invalid'; message: string }
  | { status: 'error'; message: string };

export function loadLocalPortalSettings(): PortalSettings {
  try {
    const raw = localStorage.getItem(PORTAL_SETTINGS_LOCAL_KEY);
    if (!raw) {
      return { selfRegistrationEnabled: COURSE_CONFIG.defaultSelfRegistrationEnabled };
    }
    const parsed = JSON.parse(raw) as Partial<PortalSettings> | null;
    if (parsed && typeof parsed === 'object') {
      return {
        selfRegistrationEnabled:
          typeof parsed.selfRegistrationEnabled === 'boolean'
            ? parsed.selfRegistrationEnabled
            : COURSE_CONFIG.defaultSelfRegistrationEnabled,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
      };
    }
  } catch {
    // Fallback to default
  }
  return { selfRegistrationEnabled: COURSE_CONFIG.defaultSelfRegistrationEnabled };
}

function saveLocalPortalSettings(settings: PortalSettings): void {
  try {
    localStorage.setItem(PORTAL_SETTINGS_LOCAL_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export async function fetchPortalSettingsFromSheet(): Promise<PortalSettings> {
  const endpoint = getConfiguredSheetsUrl();
  if (endpoint) {
    try {
      const separator = endpoint.includes('?') ? '&' : '?';
      const response = await fetch(`${endpoint}${separator}action=getPortalSettings`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (response.ok) {
        const data: unknown = await response.json();
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          const payload = data as Record<string, unknown>;
          const rawSettings =
            payload.portalSettings && typeof payload.portalSettings === 'object'
              ? (payload.portalSettings as Record<string, unknown>)
              : typeof payload.selfRegistrationEnabled === 'boolean'
                ? payload
                : null;
          if (rawSettings) {
            const normalized: PortalSettings = {
              selfRegistrationEnabled: rawSettings.selfRegistrationEnabled !== false,
              updatedAt:
                typeof rawSettings.updatedAt === 'string' ? rawSettings.updatedAt : undefined,
            };
            saveLocalPortalSettings(normalized);
            return normalized;
          }
        }
      }
    } catch {
      // Fall back to local cache
    }
  }

  return loadLocalPortalSettings();
}

function saveStudentToLocalRegistry(student: Student): void {
  try {
    const raw = localStorage.getItem(LOCAL_REGISTERED_STUDENTS_KEY);
    const list: Array<Record<string, unknown>> = raw ? (JSON.parse(raw) as Array<Record<string, unknown>>) : [];
    const safeList = Array.isArray(list) ? list : [];
    const compactCode = normalizeCodeCompact(student.code);
    const normalizedAccess = parseUnlockedAccess(student.unlockedAccess);
    const normalizedBound = serializeBoundDeviceIds(parseBoundDeviceIds(student.boundDeviceId));
    const nextRecord = {
      studentId: student.id,
      studentName: student.name,
      studentCode: student.code,
      totalSolved: 0,
      correctCount: 0,
      wrongCount: 0,
      accuracyPercent: 0,
      activeMinutes: 0,
      overallProgressPercent: 0,
      lastActive: new Date().toISOString(),
      chaptersBreakdown: [],
      unlockedAccess: normalizedAccess,
      boundDeviceId: normalizedBound,
      accessSig: signLocalRegistryRecord({
        studentId: student.id,
        studentCode: student.code,
        unlockedAccess: normalizedAccess,
        boundDeviceId: normalizedBound,
      }),
    };
    const existingIdx = safeList.findIndex(
      (item) =>
        normalizeCodeCompact(String(item.studentCode ?? item.code ?? '')) === compactCode
    );
    if (existingIdx === -1) {
      safeList.unshift(nextRecord);
    } else {
      safeList[existingIdx] = { ...safeList[existingIdx], ...nextRecord };
    }
    localStorage.setItem(LOCAL_REGISTERED_STUDENTS_KEY, JSON.stringify(safeList));
  } catch {
    // Ignore storage quota errors
  }
}

function hasLocalDuplicateCode(code: string): boolean {
  const compact = normalizeCodeCompact(code);
  if (!compact) return false;
  if (ALLOWED_STUDENTS.some((s) => normalizeCodeCompact(s.code) === compact)) {
    return true;
  }
  try {
    const raw = localStorage.getItem(LOCAL_REGISTERED_STUDENTS_KEY);
    if (!raw) return false;
    const list = JSON.parse(raw) as Array<Record<string, unknown>>;
    if (!Array.isArray(list)) return false;
    return list.some(
      (item) =>
        normalizeCodeCompact(String(item.studentCode ?? item.code ?? '')) === compact ||
        normalizeCodeCompact(String(item.studentId ?? item.id ?? '')) === compact
    );
  } catch {
    return false;
  }
}

/**
 * Self-service student registration:
 * - Validates full name and chosen/generated access code.
 * - Verifies self-registration is enabled and checks case-insensitive duplicate codes
 *   against Google Sheets and local registry.
 * - Creates a new student row with initial chapters from COURSE_CONFIG and binds
 *   the current device ID (preserving the 2-device maximum rule).
 */
export async function registerStudentSelfService(
  rawName: string,
  rawCode: string
): Promise<StudentRegistrationResult> {
  const validation = validateStudentRegistration(rawName, rawCode);
  if (!validation.ok) {
    return { status: 'invalid', message: validation.error };
  }

  const { name, code } = validation;
  const compactCode = normalizeCodeCompact(code);
  const clientDeviceId = getOrCreateClientDeviceId();
  const initialAccess = createDefaultFreeTrialAccess();
  const endpoint = getConfiguredSheetsUrl();

  // Check local portal setting first if offline
  const localSettings = loadLocalPortalSettings();
  if (!endpoint && !localSettings.selfRegistrationEnabled) {
    return {
      status: 'disabled',
      message: 'Self-registration is currently disabled by your instructor.',
    };
  }

  // Pre-check Google Sheets using public non-PII endpoints (`getPortalSettings` and `checkCodeAvailable`)
  if (endpoint) {
    const separator = endpoint.includes('?') ? '&' : '?';
    try {
      const settingsRes = await fetch(`${endpoint}${separator}action=getPortalSettings`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (settingsRes.ok) {
        const data: unknown = await settingsRes.json();
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          const payload = data as Record<string, unknown>;
          if (payload.portalSettings && typeof payload.portalSettings === 'object') {
            const ps = payload.portalSettings as Record<string, unknown>;
            const enabled = ps.selfRegistrationEnabled !== false;
            saveLocalPortalSettings({
              selfRegistrationEnabled: enabled,
              updatedAt: typeof ps.updatedAt === 'string' ? ps.updatedAt : undefined,
            });
            if (!enabled) {
              return {
                status: 'disabled',
                message: 'Self-registration is currently disabled by your instructor.',
              };
            }
          }
        }
      }
    } catch {
      // Continue to duplicate check and POST registration
    }

    try {
      const checkRes = await fetch(
        `${endpoint}${separator}action=checkCodeAvailable&code=${encodeURIComponent(code)}`,
        { method: 'GET', cache: 'no-store' }
      );
      if (checkRes.ok) {
        const checkData: unknown = await checkRes.json();
        if (
          checkData &&
          typeof checkData === 'object' &&
          !Array.isArray(checkData) &&
          (checkData as { ok?: unknown }).ok === true &&
          (checkData as { available?: unknown }).available === false
        ) {
          return {
            status: 'duplicate',
            message: 'Code already taken, please choose another.',
          };
        }
      }
    } catch {
      // Continue with local duplicate check and remote POST attempt below
    }
  }

  if (hasLocalDuplicateCode(code)) {
    return {
      status: 'duplicate',
      message: 'Code already taken, please choose another.',
    };
  }

  let syncedRemotely = false;
  let resolvedAccess: UnlockedAccess = initialAccess;
  let resolvedBoundDeviceId = clientDeviceId;

  if (endpoint) {
    const postBody = JSON.stringify({
      action: 'registerStudent',
      selfRegister: true,
      studentId: code,
      studentName: name,
      studentCode: code,
      unlockedAccess: initialAccess,
      allowedChapters: initialAccess.chapters,
      boundDeviceId: clientDeviceId,
      deviceId: clientDeviceId,
    });

    try {
      // Use CORS-simple text/plain POST first so we can read authoritative Apps Script JSON errors
      const postRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: postBody,
      });

      if (postRes.ok) {
        try {
          const resultData = (await postRes.json()) as Record<string, unknown>;
          if (resultData.disabled === true) {
            saveLocalPortalSettings({ selfRegistrationEnabled: false });
            return {
              status: 'disabled',
              message:
                typeof resultData.error === 'string' && resultData.error.trim()
                  ? resultData.error
                  : 'Self-registration is currently disabled by your instructor.',
            };
          }
          if (resultData.duplicate === true || resultData.alreadyExists === true) {
            return {
              status: 'duplicate',
              message:
                typeof resultData.error === 'string' && resultData.error.trim()
                  ? resultData.error
                  : 'Code already taken, please choose another.',
            };
          }
          if (resultData.invalid === true) {
            return {
              status: 'invalid',
              message:
                typeof resultData.error === 'string' && resultData.error.trim()
                  ? resultData.error
                  : 'Please check your name and access code format.',
            };
          }
          if (resultData.ok === false) {
            return {
              status: 'error',
              message:
                typeof resultData.error === 'string' && resultData.error.trim()
                  ? resultData.error
                  : 'Could not complete registration. Please try again.',
            };
          }
          if (resultData.student && typeof resultData.student === 'object') {
            const serverStudent = resultData.student as Record<string, unknown>;
            if (serverStudent.unlockedAccess) {
              resolvedAccess = parseUnlockedAccess(serverStudent.unlockedAccess);
            }
            if (serverStudent.boundDeviceId) {
              resolvedBoundDeviceId = serializeBoundDeviceIds(
                parseBoundDeviceIds(serverStudent.boundDeviceId)
              );
            }
          }
          syncedRemotely = true;
        } catch {
          // Non-JSON 200 response still indicates POST completed
          syncedRemotely = true;
        }
      }
    } catch {
      // Fallback to no-cors POST if cross-origin redirect response is opaque
      try {
        await fetch(endpoint, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: postBody,
        });
        syncedRemotely = true;
      } catch {
        syncedRemotely = false;
      }
    }
  }

  const createdStudent: Student = {
    id: code,
    name,
    code,
    unlockedAccess: resolvedAccess,
    boundDeviceId: resolvedBoundDeviceId,
  };

  saveStudentToLocalRegistry(createdStudent);
  registerDynamicStudentInMemory(createdStudent);

  return {
    status: 'ok',
    student: createdStudent,
    syncedRemotely,
  };
}

function updateLocalStudentBoundDevice(studentId: string, studentCode: string, deviceId: string): void {
  const normId = normalizeCredential(studentId);
  const compactCode = normalizeCodeCompact(studentCode);
  const cleanDeviceId = deviceId.trim();
  if (!cleanDeviceId) return;
  try {
    const raw = localStorage.getItem(LOCAL_REGISTERED_STUDENTS_KEY);
    if (!raw) return;
    const list = JSON.parse(raw) as Array<Record<string, unknown>>;
    if (!Array.isArray(list)) return;
    let changed = false;
    for (const item of list) {
      const itemId = normalizeCredential(String(item.studentId ?? item.id ?? ''));
      const itemCode = normalizeCodeCompact(String(item.studentCode ?? item.code ?? ''));
      if ((normId && itemId === normId) || (compactCode && itemCode === compactCode)) {
        const evaluation = evaluateDeviceBinding(item.boundDeviceId, cleanDeviceId);
        if (evaluation.allowed) {
          const parsedAccess = parseUnlockedAccess(item.unlockedAccess);
          const hadValidSig = verifyLocalRegistryRecord({
            studentId: String(item.studentId ?? item.id ?? studentId),
            studentCode: String(item.studentCode ?? item.code ?? studentCode),
            unlockedAccess: parsedAccess,
            boundDeviceId: serializeBoundDeviceIds(parseBoundDeviceIds(item.boundDeviceId)),
            accessSig: item.accessSig,
          });
          const safeAccess = hadValidSig ? parsedAccess : createDefaultFreeTrialAccess();
          item.unlockedAccess = safeAccess;
          item.boundDeviceId = evaluation.nextBoundString;
          item.accessSig = signLocalRegistryRecord({
            studentId: String(item.studentId ?? item.id ?? studentId),
            studentCode: String(item.studentCode ?? item.code ?? studentCode),
            unlockedAccess: safeAccess,
            boundDeviceId: evaluation.nextBoundString,
          });
          changed = true;
        }
      }
    }
    if (changed) {
      localStorage.setItem(LOCAL_REGISTERED_STUDENTS_KEY, JSON.stringify(list));
    }
  } catch {
    // Ignore storage errors
  }
}

export async function bindStudentDeviceInSheet(
  student: Pick<Student, 'id' | 'name' | 'code'>,
  deviceId: string
): Promise<void> {
  const cleanDeviceId = deviceId.trim();
  if (!cleanDeviceId) return;
  updateLocalStudentBoundDevice(student.id, student.code, cleanDeviceId);
  const endpoint = getConfiguredSheetsUrl();
  if (!endpoint) return;

  try {
    await fetch(endpoint, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'bindDevice',
        studentId: student.id,
        studentName: student.name,
        studentCode: student.code,
        deviceId: cleanDeviceId,
        boundDeviceId: cleanDeviceId,
      }),
    });
  } catch {
    // Ignore transient network errors; saved locally
  }
}

function findLocallyRegisteredStudent(name: string, code: string): Student | null {
  const cleanedName = normalizeCredential(name);
  const cleanedCode = normalizeCredential(code);
  const compactCode = normalizeCodeCompact(code);
  if (!cleanedName || !cleanedCode) return null;

  try {
    const raw = localStorage.getItem(LOCAL_REGISTERED_STUDENTS_KEY);
    if (!raw) return null;
    const list = JSON.parse(raw) as Array<{
      studentId?: string;
      id?: string;
      studentName?: string;
      name?: string;
      studentCode?: string;
      code?: string;
      unlockedAccess?: unknown;
      boundDeviceId?: unknown;
      accessSig?: unknown;
    }>;

    if (!Array.isArray(list)) return null;

    for (const item of list) {
      const sName = String(item.studentName ?? item.name ?? '').trim().replace(/\s+/g, ' ');
      const sCode = String(item.studentCode ?? item.code ?? '').trim().replace(/\s+/g, ' ');
      const sId = String(item.studentId ?? item.id ?? sCode).trim();

      const nameMatches =
        normalizeCredential(sName) === cleanedName || normalizeCredential(sId) === cleanedName;
      const codeMatches =
        normalizeCredential(sCode) === cleanedCode || normalizeCodeCompact(sCode) === compactCode;

      if (nameMatches && codeMatches) {
        const parsedAccess = parseUnlockedAccess(item.unlockedAccess);
        const normalizedBound = serializeBoundDeviceIds(parseBoundDeviceIds(item.boundDeviceId));
        const isIntegrityValid = verifyLocalRegistryRecord({
          studentId: sId,
          studentCode: sCode,
          unlockedAccess: parsedAccess,
          boundDeviceId: normalizedBound,
          accessSig: item.accessSig,
        });
        const matched: Student = {
          id: sId,
          name: sName,
          code: sCode,
          unlockedAccess: isIntegrityValid ? parsedAccess : createDefaultFreeTrialAccess(),
          boundDeviceId: normalizedBound,
        };
        registerDynamicStudentInMemory(matched);
        return matched;
      }
    }
  } catch {
    return null;
  }

  return null;
}

function findLocalSessionOverride(
  studentId: string,
  studentCode: string
): StudentSheetSessionState | null {
  const normId = normalizeCredential(studentId);
  const compactCode = normalizeCodeCompact(studentCode);
  try {
    const raw = localStorage.getItem(LOCAL_REGISTERED_STUDENTS_KEY);
    if (!raw) return null;
    const list = JSON.parse(raw) as Array<{
      studentId?: string;
      id?: string;
      studentCode?: string;
      code?: string;
      unlockedAccess?: unknown;
      boundDeviceId?: unknown;
      accessSig?: unknown;
    }>;
    if (!Array.isArray(list)) return null;

    for (const item of list) {
      const sId = String(item.studentId ?? item.id ?? '').trim();
      const sCode = String(item.studentCode ?? item.code ?? '').trim();
      const itemId = normalizeCredential(sId);
      const itemCode = normalizeCodeCompact(sCode);
      if ((normId && itemId === normId) || (compactCode && itemCode === compactCode)) {
        const parsedAccess = parseUnlockedAccess(item.unlockedAccess);
        const normalizedBound = serializeBoundDeviceIds(parseBoundDeviceIds(item.boundDeviceId));
        const isIntegrityValid = verifyLocalRegistryRecord({
          studentId: sId,
          studentCode: sCode,
          unlockedAccess: parsedAccess,
          boundDeviceId: normalizedBound,
          accessSig: item.accessSig,
        });
        if (!isIntegrityValid) {
          return null;
        }
        return {
          unlockedAccess: parsedAccess,
          boundDeviceId: normalizedBound,
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Verifies student credentials, `status === 'Active'`, and composite `deviceId` fingerprint
 * directly in Code.gs (`action: 'login'`) before receiving `allowedChapters` / `unlockedAccess`.
 */
export async function verifyStudentFromSheet(
  name: string,
  code: string
): Promise<StudentVerificationResult> {
  const cleanedName = name.trim().replace(/\s+/g, ' ');
  const cleanedCode = code.trim();
  const normalizedInputName = normalizeCredential(cleanedName);
  const normalizedInputCode = normalizeCredential(cleanedCode);
  if (!normalizedInputName || !normalizedInputCode) {
    return { status: 'not_found' };
  }

  const clientDeviceId = getOrCreateClientDeviceId();
  const endpoint = getConfiguredSheetsUrl();

  if (endpoint) {
    let responseData: Record<string, unknown> | null = null;
    try {
      const postRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'login',
          name: cleanedName,
          studentName: cleanedName,
          code: cleanedCode,
          studentCode: cleanedCode,
          deviceId: clientDeviceId,
        }),
      });
      if (postRes.ok) {
        const json = (await postRes.json()) as unknown;
        if (json && typeof json === 'object' && !Array.isArray(json)) {
          responseData = json as Record<string, unknown>;
        }
      }
    } catch {
      // Fallback to GET ?action=login if POST redirect encounters CORS issue
      try {
        const separator = endpoint.includes('?') ? '&' : '?';
        const getUrl =
          `${endpoint}${separator}action=login` +
          `&name=${encodeURIComponent(cleanedName)}` +
          `&code=${encodeURIComponent(cleanedCode)}` +
          `&deviceId=${encodeURIComponent(clientDeviceId)}`;
        const getRes = await fetch(getUrl, { method: 'GET', cache: 'no-store' });
        if (getRes.ok) {
          const json = (await getRes.json()) as unknown;
          if (json && typeof json === 'object' && !Array.isArray(json)) {
            responseData = json as Record<string, unknown>;
          }
        }
      } catch {
        // Network offline — handled below via local fallback
      }
    }

    if (responseData) {
      if (responseData.ok === true && responseData.student && typeof responseData.student === 'object') {
        const s = responseData.student as Record<string, unknown>;
        const rawAccess =
          s.unlockedAccess ??
          (Array.isArray(s.allowedChapters) ? { chapters: s.allowedChapters } : undefined);
        const boundStr = serializeBoundDeviceIds(
          parseBoundDeviceIds(s.boundDeviceId ?? s.boundDevices ?? clientDeviceId)
        );
        const matched: Student = {
          id: String(s.studentId ?? s.studentCode ?? cleanedCode).trim(),
          name: String(s.studentName ?? cleanedName).trim().replace(/\s+/g, ' '),
          code: String(s.studentCode ?? cleanedCode).trim(),
          status: typeof s.status === 'string' ? s.status : 'Active',
          unlockedAccess: parseUnlockedAccess(rawAccess),
          boundDeviceId: boundStr || clientDeviceId,
        };
        saveStudentToLocalRegistry(matched);
        registerDynamicStudentInMemory(matched);
        return { status: 'ok', student: matched };
      }

      if (responseData.banned === true) {
        return {
          status: 'banned',
          message:
            typeof responseData.error === 'string' && responseData.error.trim()
              ? responseData.error
              : ACCOUNT_BANNED_WARNING,
        };
      }

      if (responseData.deviceLocked === true) {
        return {
          status: 'device_locked',
          message:
            typeof responseData.error === 'string' && responseData.error.trim()
              ? responseData.error
              : DEVICE_LOCKED_WARNING_AR,
        };
      }

      if (responseData.notFound === true || responseData.ok === false) {
        return { status: 'not_found' };
      }
    }
  }

  const localDynamic = findLocallyRegisteredStudent(name, code);
  if (localDynamic) {
    const localBindingCheck = evaluateDeviceBinding(localDynamic.boundDeviceId, clientDeviceId);
    if (!localBindingCheck.allowed) {
      return {
        status: 'device_locked',
        message: DEVICE_LOCKED_WARNING_AR,
      };
    }
    const boundStudent: Student = {
      ...localDynamic,
      boundDeviceId: localBindingCheck.nextBoundString,
    };
    if (localBindingCheck.needsBind) {
      void bindStudentDeviceInSheet(boundStudent, clientDeviceId);
    }
    return { status: 'ok', student: boundStudent };
  }

  const fallback = authenticateStudent(name, code);
  if (fallback) {
    return {
      status: 'ok',
      student: {
        ...fallback,
        unlockedAccess: parseUnlockedAccess(fallback.unlockedAccess),
        boundDeviceId: clientDeviceId,
      },
    };
  }

  return { status: 'not_found' };
}

/**
 * Fetches only the signed-in student's own session permissions (`unlockedAccess`), status,
 * and device binding (`boundDeviceId`) from Google Sheets via `action: 'getStudentSession'`.
 */
export async function fetchStudentSessionFromSheet(
  student: Pick<Student, 'id' | 'code'>
): Promise<StudentSheetSessionState | null> {
  const clientDeviceId = getOrCreateClientDeviceId();
  const endpoint = getConfiguredSheetsUrl();

  if (endpoint) {
    let responseData: Record<string, unknown> | null = null;
    try {
      const postRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'getStudentSession',
          studentId: student.id,
          studentCode: student.code,
          code: student.code,
          deviceId: clientDeviceId,
        }),
      });
      if (postRes.ok) {
        const json = (await postRes.json()) as unknown;
        if (json && typeof json === 'object' && !Array.isArray(json)) {
          responseData = json as Record<string, unknown>;
        }
      }
    } catch {
      try {
        const separator = endpoint.includes('?') ? '&' : '?';
        const getUrl =
          `${endpoint}${separator}action=getStudentSession` +
          `&studentCode=${encodeURIComponent(student.code)}` +
          `&deviceId=${encodeURIComponent(clientDeviceId)}`;
        const getRes = await fetch(getUrl, { method: 'GET', cache: 'no-store' });
        if (getRes.ok) {
          const json = (await getRes.json()) as unknown;
          if (json && typeof json === 'object' && !Array.isArray(json)) {
            responseData = json as Record<string, unknown>;
          }
        }
      } catch {
        // Fall back to local cache when offline
      }
    }

    if (responseData) {
      if (responseData.ok === true) {
        const rawAccess =
          responseData.unlockedAccess ??
          (Array.isArray(responseData.allowedChapters)
            ? { chapters: responseData.allowedChapters }
            : undefined);
        return {
          unlockedAccess: parseUnlockedAccess(rawAccess),
          boundDeviceId: serializeBoundDeviceIds(
            parseBoundDeviceIds(responseData.boundDeviceId ?? responseData.boundDevices)
          ),
          status: typeof responseData.status === 'string' ? responseData.status : 'Active',
        };
      }

      if (responseData.banned === true || responseData.deviceLocked === true) {
        return {
          unlockedAccess: { chapters: [], intlMocks: [], arabicMocks: [], patterns: [] },
          boundDeviceId: '',
          status: typeof responseData.status === 'string' ? responseData.status : 'Banned',
          banned: responseData.banned === true,
          deviceLocked: responseData.deviceLocked === true,
        };
      }
    }
  }

  return findLocalSessionOverride(student.id, student.code);
}

export async function fetchStudentAccessFromSheet(
  student: Pick<Student, 'id' | 'code'>
): Promise<UnlockedAccess | null> {
  const session = await fetchStudentSessionFromSheet(student);
  return session && !session.banned && !session.deviceLocked ? session.unlockedAccess : null;
}

function buildChaptersBreakdownFromStorage(studentId: string): ChapterBreakdownEntry[] {
  const breakdown: ChapterBreakdownEntry[] = [];
  let chapterStats: Record<string, { solved?: number; correct?: number }> = {};

  try {
    const raw = localStorage.getItem(`${STUDENT_PROGRESS_PREFIX}${studentId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        chapterStats?: Record<string, { solved?: number; correct?: number }>;
      };
      if (parsed && parsed.chapterStats) {
        chapterStats = parsed.chapterStats;
      }
    }
  } catch {
    // Use zeroed default chapter array if storage cannot be read
  }

  for (let chapterId = 1; chapterId <= TOTAL_CHAPTERS; chapterId++) {
    const stat = chapterStats[String(chapterId)];
    const solved = Math.max(0, Number(stat?.solved ?? 0));
    const correct = Math.max(0, Math.min(solved, Number(stat?.correct ?? 0)));
    const wrong = Math.max(0, solved - correct);
    breakdown.push({ chapterId, solved, correct, wrong });
  }

  return breakdown;
}

function resolveChaptersBreakdownJson(
  payload: SheetsSyncPayload & { chaptersBreakdown?: string | ChapterBreakdownEntry[] }
): string {
  if (typeof payload.chaptersBreakdown === 'string' && payload.chaptersBreakdown.trim()) {
    return payload.chaptersBreakdown;
  }
  if (Array.isArray(payload.chaptersBreakdown)) {
    return JSON.stringify(payload.chaptersBreakdown);
  }
  return JSON.stringify(buildChaptersBreakdownFromStorage(payload.studentId));
}

function saveLocalBackup(payload: EnrichedSheetsSyncPayload): void {
  try {
    const existingRaw = localStorage.getItem(LOCAL_SYNC_BACKUP_KEY);
    const records: Record<string, EnrichedSheetsSyncPayload> = existingRaw
      ? (JSON.parse(existingRaw) as Record<string, EnrichedSheetsSyncPayload>)
      : {};
    records[payload.studentId] = payload;
    localStorage.setItem(LOCAL_SYNC_BACKUP_KEY, JSON.stringify(records));
  } catch {
    // Ignore local storage errors if browser quota is exceeded
  }
}

export function getLastLocalSync(studentId: string): EnrichedSheetsSyncPayload | null {
  try {
    const existingRaw = localStorage.getItem(LOCAL_SYNC_BACKUP_KEY);
    if (!existingRaw) return null;
    const records = JSON.parse(existingRaw) as Record<string, EnrichedSheetsSyncPayload>;
    return records[studentId] ?? null;
  } catch {
    return null;
  }
}

function resolveChapterExamResultsJson(
  payload: SheetsSyncPayload & { chapterExamResults?: ChapterExamResult[] }
): string {
  if (Array.isArray(payload.chapterExamResults)) {
    return JSON.stringify(payload.chapterExamResults);
  }
  try {
    const raw = localStorage.getItem(`${STUDENT_PROGRESS_PREFIX}${payload.studentId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as { chapterExamResults?: ChapterExamResult[] };
      if (Array.isArray(parsed?.chapterExamResults)) {
        return JSON.stringify(parsed.chapterExamResults);
      }
    }
  } catch {
    // Fallback to empty array if storage cannot be read
  }
  return '[]';
}

function resolveFinalExamResultsJson(
  payload: SheetsSyncPayload & { finalExamResults?: FinalExamResult[] }
): string {
  if (Array.isArray(payload.finalExamResults)) {
    return JSON.stringify({ finalExams: payload.finalExamResults });
  }
  try {
    const raw = localStorage.getItem(`${STUDENT_PROGRESS_PREFIX}${payload.studentId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as { finalExamResults?: FinalExamResult[] };
      if (Array.isArray(parsed?.finalExamResults)) {
        return JSON.stringify({ finalExams: parsed.finalExamResults });
      }
    }
  } catch {
    // Fallback to empty object if storage cannot be read
  }
  return JSON.stringify({ finalExams: [] });
}

interface QueuedAnalyticsBatch {
  id: string;
  queuedAt: string;
  results: AnalyticsResultLogEntry[];
  exams: AnalyticsExamLogEntry[];
  wrongLog: AnalyticsWrongLogEntry[];
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function readAnalyticsRetryQueue(): QueuedAnalyticsBatch[] {
  try {
    const raw = localStorage.getItem(ANALYTICS_RETRY_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is QueuedAnalyticsBatch =>
        Boolean(item && typeof item === 'object' && typeof (item as QueuedAnalyticsBatch).id === 'string')
    );
  } catch {
    return [];
  }
}

function writeAnalyticsRetryQueue(items: QueuedAnalyticsBatch[]): void {
  try {
    if (items.length === 0) {
      localStorage.removeItem(ANALYTICS_RETRY_QUEUE_KEY);
      return;
    }
    const bounded = items.slice(-MAX_RETRY_QUEUE_ITEMS);
    localStorage.setItem(ANALYTICS_RETRY_QUEUE_KEY, JSON.stringify(bounded));
  } catch {
    // Ignore storage quota errors
  }
}

export function getPendingAnalyticsQueueCount(): number {
  return readAnalyticsRetryQueue().length;
}

export function enqueueAnalyticsBatch(payload: AnalyticsLogBatchPayload): void {
  const results = Array.isArray(payload.results) ? payload.results : [];
  const exams = Array.isArray(payload.exams) ? payload.exams : [];
  const wrongLog = Array.isArray(payload.wrongLog) ? payload.wrongLog : [];
  if (results.length === 0 && exams.length === 0 && wrongLog.length === 0) return;

  const existing = readAnalyticsRetryQueue();
  existing.push({
    id: `aq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    queuedAt: new Date().toISOString(),
    results,
    exams,
    wrongLog,
  });
  writeAnalyticsRetryQueue(existing);
}

let retryFlushInFlight = false;

/**
 * Drains offline-queued drill results, exam attempts, and wrong answers from
 * `hsk1_en_analytics_retry_queue_v1` in localStorage to Google Apps Script.
 */
export async function flushAnalyticsRetryQueue(): Promise<{
  flushedCount: number;
  remainingCount: number;
}> {
  if (retryFlushInFlight) {
    return { flushedCount: 0, remainingCount: getPendingAnalyticsQueueCount() };
  }

  const queue = readAnalyticsRetryQueue();
  if (queue.length === 0) {
    return { flushedCount: 0, remainingCount: 0 };
  }

  const endpoint = getConfiguredSheetsUrl();
  if (!endpoint || isBrowserOffline()) {
    return { flushedCount: 0, remainingCount: queue.length };
  }

  retryFlushInFlight = true;
  let totalFlushed = 0;
  try {
    let pending = [...queue];
    while (pending.length > 0) {
      if (isBrowserOffline()) break;

      const chunk: QueuedAnalyticsBatch[] = [];
      const mergedResults: AnalyticsResultLogEntry[] = [];
      const mergedExams: AnalyticsExamLogEntry[] = [];
      const mergedWrongs: AnalyticsWrongLogEntry[] = [];

      for (const batch of pending) {
        if (
          chunk.length > 0 &&
          (chunk.length >= 10 || mergedWrongs.length + batch.wrongLog.length > 250)
        ) {
          break;
        }
        chunk.push(batch);
        mergedResults.push(...batch.results);
        mergedExams.push(...batch.exams);
        mergedWrongs.push(...batch.wrongLog);
      }

      const clientDeviceId = getOrCreateClientDeviceId();
      await fetch(endpoint, {
        method: 'POST',
        mode: 'no-cors',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify({
          action: 'logAnalyticsBatch',
          deviceId: clientDeviceId,
          device: clientDeviceId,
          results: mergedResults,
          exams: mergedExams,
          wrongLog: mergedWrongs,
        }),
      });

      const flushedIds = new Set(chunk.map((q) => q.id));
      const latest = readAnalyticsRetryQueue().filter((q) => !flushedIds.has(q.id));
      writeAnalyticsRetryQueue(latest);
      totalFlushed += chunk.length;
      pending = pending.slice(chunk.length);
    }

    return { flushedCount: totalFlushed, remainingCount: readAnalyticsRetryQueue().length };
  } catch {
    return { flushedCount: totalFlushed, remainingCount: readAnalyticsRetryQueue().length };
  } finally {
    retryFlushInFlight = false;
  }
}

/**
 * Posts standalone granular analytics (e.g., partial active-study duration or direct logs)
 * with automatic offline retry queueing in localStorage.
 */
export async function logAnalyticsEvents(
  payload: AnalyticsLogBatchPayload
): Promise<{ syncedRemotely: boolean; queuedOffline: boolean }> {
  const results = Array.isArray(payload.results) ? payload.results : [];
  const exams = Array.isArray(payload.exams) ? payload.exams : [];
  const wrongLog = Array.isArray(payload.wrongLog) ? payload.wrongLog : [];
  if (results.length === 0 && exams.length === 0 && wrongLog.length === 0) {
    return { syncedRemotely: false, queuedOffline: false };
  }

  const endpoint = getConfiguredSheetsUrl();
  if (!endpoint || isBrowserOffline()) {
    enqueueAnalyticsBatch({ results, exams, wrongLog });
    return { syncedRemotely: false, queuedOffline: true };
  }

  const clientDeviceId = getOrCreateClientDeviceId();
  try {
    const body =
      results.length === 1 && exams.length === 0
        ? {
            action: 'logResult',
            deviceId: clientDeviceId,
            device: clientDeviceId,
            resultEntry: results[0],
            wrongEntries: wrongLog,
          }
        : exams.length === 1 && results.length === 0
          ? {
              action: 'logExam',
              deviceId: clientDeviceId,
              device: clientDeviceId,
              examEntry: exams[0],
              wrongEntries: wrongLog,
            }
          : {
              action: 'logAnalyticsBatch',
              deviceId: clientDeviceId,
              device: clientDeviceId,
              results,
              exams,
              wrongLog,
            };

    await fetch(endpoint, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(body),
    });

    void flushAnalyticsRetryQueue();
    return { syncedRemotely: true, queuedOffline: false };
  } catch {
    enqueueAnalyticsBatch({ results, exams, wrongLog });
    return { syncedRemotely: false, queuedOffline: true };
  }
}

export async function syncStudentStatsToSheets(
  payload: SheetsSyncPayload & { chaptersBreakdown?: string | ChapterBreakdownEntry[] }
): Promise<SyncResult> {
  const timestamp = new Date().toISOString();
  const clientDeviceId = getOrCreateClientDeviceId();
  const enrichedPayload: EnrichedSheetsSyncPayload = {
    ...payload,
    deviceId: clientDeviceId,
    device: clientDeviceId,
    chaptersBreakdown: resolveChaptersBreakdownJson(payload),
    hskMockResults: resolveChapterExamResultsJson(payload),
    hskPatternStats: resolveFinalExamResultsJson(payload),
  };

  saveLocalBackup(enrichedPayload);

  const queuedGranular: AnalyticsLogBatchPayload = {
    results: payload.resultEntry ? [payload.resultEntry] : [],
    exams: payload.examEntry ? [payload.examEntry] : [],
    wrongLog: Array.isArray(payload.wrongEntries) ? payload.wrongEntries : [],
  };
  const hasGranular =
    (queuedGranular.results?.length ?? 0) > 0 ||
    (queuedGranular.exams?.length ?? 0) > 0 ||
    (queuedGranular.wrongLog?.length ?? 0) > 0;

  const endpoint = getConfiguredSheetsUrl();
  if (!endpoint || isBrowserOffline()) {
    if (hasGranular) {
      enqueueAnalyticsBatch(queuedGranular);
    }
    return {
      syncedRemotely: false,
      savedLocally: true,
      timestamp,
    };
  }

  try {
    await fetch(endpoint, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(enrichedPayload),
    });

    // Drain any previously offline-queued granular events now that the network succeeded
    void flushAnalyticsRetryQueue();

    return {
      syncedRemotely: true,
      savedLocally: true,
      timestamp,
    };
  } catch {
    if (hasGranular) {
      enqueueAnalyticsBatch(queuedGranular);
    }
    return {
      syncedRemotely: false,
      savedLocally: true,
      timestamp,
    };
  }
}

export const TEACHER_BROADCAST_LOCAL_KEY = STORAGE_KEYS.TEACHER_BROADCAST;

export function sanitizeBroadcastUrl(rawUrl?: string): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function normalizeTeacherBroadcast(raw: unknown): TeacherBroadcast | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const styleCandidate = String(obj.style ?? 'info');
  const style: BroadcastStyle =
    styleCandidate === 'important' || styleCandidate === 'promo' ? styleCandidate : 'info';
  const message = String(obj.message ?? '').trim();
  const enabled = Boolean(obj.enabled);
  const updatedAt =
    typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
      ? obj.updatedAt.trim()
      : new Date().toISOString();
  const id =
    typeof obj.id === 'string' && obj.id.trim()
      ? obj.id.trim()
      : `bc_${message.slice(0, 24)}_${updatedAt}`;
  const ctaLabel = typeof obj.ctaLabel === 'string' ? obj.ctaLabel.trim() : '';
  const ctaUrl = sanitizeBroadcastUrl(typeof obj.ctaUrl === 'string' ? obj.ctaUrl : undefined);

  return {
    id,
    enabled,
    message,
    style,
    ctaLabel: ctaLabel || undefined,
    ctaUrl,
    updatedAt,
  };
}

export function loadLocalTeacherBroadcast(): TeacherBroadcast | null {
  try {
    const raw = localStorage.getItem(TEACHER_BROADCAST_LOCAL_KEY);
    if (!raw) return null;
    return normalizeTeacherBroadcast(JSON.parse(raw));
  } catch {
    return null;
  }
}

/**
 * Fetches the active instructor announcement banner from Google Sheets via `?action=getBroadcast`,
 * with silent fallback to local storage when offline.
 */
export async function fetchTeacherBroadcast(): Promise<TeacherBroadcast | null> {
  const endpoint = getConfiguredSheetsUrl();

  if (endpoint) {
    try {
      const separator = endpoint.includes('?') ? '&' : '?';
      const response = await fetch(`${endpoint}${separator}action=getBroadcast`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (response.ok) {
        const data: unknown = await response.json();
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          const payload = data as Record<string, unknown>;
          if ('broadcast' in payload) {
            const normalized = normalizeTeacherBroadcast(payload.broadcast);
            try {
              if (normalized) {
                localStorage.setItem(TEACHER_BROADCAST_LOCAL_KEY, JSON.stringify(normalized));
              } else {
                localStorage.removeItem(TEACHER_BROADCAST_LOCAL_KEY);
              }
            } catch {
              // Ignore storage errors
            }
            return normalized;
          }
          const direct = normalizeTeacherBroadcast(payload);
          if (direct) {
            try {
              localStorage.setItem(TEACHER_BROADCAST_LOCAL_KEY, JSON.stringify(direct));
            } catch {
              // Ignore storage errors
            }
            return direct;
          }
        }
      }
    } catch {
      // Silent fallback to local storage on network failure
    }
  }

  return loadLocalTeacherBroadcast();
}

export type LessonFetchResult =
  | { ok: true; chapter: ChapterData }
  | {
      ok: false;
      error: string;
      banned?: boolean;
      deviceMismatch?: boolean;
      locked?: boolean;
      notSeeded?: boolean;
      unauthorized?: boolean;
    };

/**
 * Fetches a single chapter's vocabulary and sentence payload directly from Google Sheets ("Curriculum" tab)
 * using `action: 'getLesson'`. Server verifies active student name, code, bound deviceId, and allowedChapters.
 * Never persists curriculum payloads into localStorage or sessionStorage.
 */
export async function fetchLessonFromServer(
  student: Student,
  chapterId: number
): Promise<LessonFetchResult> {
  const endpoint = getConfiguredSheetsUrl();
  if (!endpoint) {
    return {
      ok: false,
      error: 'Google Sheets Web App URL is not configured.',
    };
  }

  const clientDeviceId = getOrCreateClientDeviceId();
  let responseData: Record<string, unknown> | null = null;

  try {
    const postRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'getLesson',
        name: student.name,
        studentName: student.name,
        code: student.code,
        studentCode: student.code,
        deviceId: clientDeviceId,
        chapter: chapterId,
      }),
    });
    if (postRes.ok) {
      const json = (await postRes.json()) as unknown;
      if (json && typeof json === 'object' && !Array.isArray(json)) {
        responseData = json as Record<string, unknown>;
      }
    }
  } catch {
    // Fallback to GET ?action=getLesson if POST redirect encounters CORS issue
    try {
      const separator = endpoint.includes('?') ? '&' : '?';
      const getUrl =
        `${endpoint}${separator}action=getLesson` +
        `&name=${encodeURIComponent(student.name)}` +
        `&code=${encodeURIComponent(student.code)}` +
        `&deviceId=${encodeURIComponent(clientDeviceId)}` +
        `&chapter=${encodeURIComponent(String(chapterId))}`;
      const getRes = await fetch(getUrl, { method: 'GET', cache: 'no-store' });
      if (getRes.ok) {
        const json = (await getRes.json()) as unknown;
        if (json && typeof json === 'object' && !Array.isArray(json)) {
          responseData = json as Record<string, unknown>;
        }
      }
    } catch {
      return {
        ok: false,
        error: 'Network error while fetching lesson content from the server.',
      };
    }
  }

  if (!responseData) {
    return {
      ok: false,
      error: 'Unable to retrieve lesson payload from the server.',
    };
  }

  if (responseData.ok === true && responseData.lesson && typeof responseData.lesson === 'object') {
    const raw = responseData.lesson as Record<string, unknown>;
    const vocab = Array.isArray(raw.vocab) ? (raw.vocab as ChapterData['vocab']) : [];
    const sentences = Array.isArray(raw.sentences)
      ? (raw.sentences as ChapterData['sentences'])
      : [];
    const resolvedId =
      typeof raw.id === 'number' && Number.isFinite(raw.id) ? raw.id : chapterId;

    return {
      ok: true,
      chapter: {
        id: resolvedId,
        chineseNumeral: typeof raw.chineseNumeral === 'string' ? raw.chineseNumeral : '',
        titleAr: typeof raw.titleAr === 'string' ? raw.titleAr : `Chapter ${resolvedId}`,
        subtitleAr: typeof raw.subtitleAr === 'string' ? raw.subtitleAr : '',
        vocabCount: vocab.length,
        sentenceCount: sentences.length,
        vocab,
        sentences,
      },
    };
  }

  return {
    ok: false,
    error:
      typeof responseData.error === 'string' && responseData.error.trim()
        ? responseData.error
        : 'Unable to load this chapter.',
    banned: responseData.banned === true,
    deviceMismatch: responseData.deviceMismatch === true,
    locked: responseData.locked === true,
    notSeeded: responseData.notSeeded === true,
    unauthorized: responseData.unauthorized === true,
  };
}


