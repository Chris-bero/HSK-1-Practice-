import { COURSE_CONFIG, STORAGE_KEYS } from '../config/appConfig';
import { UnlockedAccess } from '../types';

export const TOTAL_COURSE_CHAPTERS = COURSE_CONFIG.totalChapters;

export const ALL_CHAPTER_IDS: number[] = Array.from(
  { length: TOTAL_COURSE_CHAPTERS },
  (_, idx) => idx + 1
);

export const DEFAULT_FREE_TRIAL_ACCESS: UnlockedAccess = {
  chapters: [...COURSE_CONFIG.initialAllowedChapters],
  intlMocks: [],
  arabicMocks: [],
  patterns: [],
};

export function createDefaultFreeTrialAccess(): UnlockedAccess {
  return {
    chapters: [...COURSE_CONFIG.initialAllowedChapters],
    intlMocks: [],
    arabicMocks: [],
    patterns: [],
  };
}

export function createFullVipAccess(): UnlockedAccess {
  return {
    chapters: [...ALL_CHAPTER_IDS],
    intlMocks: [],
    arabicMocks: [],
    patterns: [],
  };
}

function sanitizeRangeArray(raw: unknown, max: number): number[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= max)
    )
  ).sort((a, b) => a - b);
}

/**
 * Parses student chapter access permissions with backward compatibility
 * for legacy rows using `chapters: "ALL"`.
 */
export function parseUnlockedAccess(raw: unknown): UnlockedAccess {
  if (!raw) {
    return createDefaultFreeTrialAccess();
  }

  let obj: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return createDefaultFreeTrialAccess();
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return createDefaultFreeTrialAccess();
    }
  }

  if (!obj || typeof obj !== 'object') {
    return createDefaultFreeTrialAccess();
  }

  const record = obj as {
    chapters?: unknown;
  };

  let chapters: number[] = [1];
  if (typeof record.chapters === 'string' && record.chapters.trim().toUpperCase() === 'ALL') {
    chapters = [...ALL_CHAPTER_IDS];
  } else if (Array.isArray(record.chapters)) {
    chapters = sanitizeRangeArray(record.chapters, TOTAL_COURSE_CHAPTERS);
  }

  return { chapters, intlMocks: [], arabicMocks: [], patterns: [] };
}

export function isChapterUnlocked(
  access: UnlockedAccess | undefined | null,
  chapterId: number
): boolean {
  const resolved = access ? parseUnlockedAccess(access) : DEFAULT_FREE_TRIAL_ACCESS;
  return resolved.chapters.includes(chapterId);
}

export function countUnlockedChapters(access: UnlockedAccess | undefined | null): number {
  const resolved = access ? parseUnlockedAccess(access) : DEFAULT_FREE_TRIAL_ACCESS;
  return resolved.chapters.length;
}

const CLIENT_DEVICE_ID_KEY = STORAGE_KEYS.CLIENT_DEVICE_ID;

export const MAX_BOUND_DEVICES = COURSE_CONFIG.maxBoundDevices;

export const ACCESS_CODE_MIN_LENGTH = 4;
export const ACCESS_CODE_MAX_LENGTH = 32;
const ACCESS_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{3,31}$/;

export function normalizeStudentName(raw: string): string {
  return raw.replace(/[\r\n\t]+/g, ' ').trim().replace(/\s+/g, ' ');
}

export function normalizeAccessCode(raw: string): string {
  return raw.trim().replace(/\s+/g, '').toUpperCase();
}

export function validateStudentRegistration(
  rawName: string,
  rawCode: string
): { ok: true; name: string; code: string } | { ok: false; error: string } {
  const name = normalizeStudentName(rawName);
  const code = normalizeAccessCode(rawCode);

  if (name.length < 2) {
    return { ok: false, error: 'Please enter your full name (at least 2 characters).' };
  }
  if (name.length > 80) {
    return { ok: false, error: 'Student name must be 80 characters or fewer.' };
  }
  if (/^[=+\-@]/.test(name)) {
    return { ok: false, error: 'Student name must start with a letter or number.' };
  }

  if (code.length < ACCESS_CODE_MIN_LENGTH || code.length > ACCESS_CODE_MAX_LENGTH) {
    return {
      ok: false,
      error: `Access code must be between ${ACCESS_CODE_MIN_LENGTH} and ${ACCESS_CODE_MAX_LENGTH} characters.`,
    };
  }
  if (!ACCESS_CODE_PATTERN.test(code)) {
    return {
      ok: false,
      error:
        'Access code must start with a letter or number and use only letters, numbers, hyphens (-), or underscores (_).',
    };
  }

  return { ok: true, name, code };
}

export function generateFriendlyAccessCode(prefix = COURSE_CONFIG.courseCodePrefix): string {
  const cleanPrefix = prefix.replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'HSK';
  let num = 0;
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      num = 1000 + (buf[0] % 9000);
    }
  } catch {
    // Fallback below
  }
  if (num < 1000 || num > 9999) {
    num = 1000 + Math.floor(Math.random() * 9000);
  }
  return `${cleanPrefix}-${num}`;
}

/**
 * Parses a stored `boundDeviceId` value (empty, single ID string, comma-separated string,
 * or array of IDs) into a deduplicated array of non-empty device IDs.
 */
export function parseBoundDeviceIds(raw: unknown): string[] {
  if (!raw) return [];

  let candidates: unknown[] = [];
  if (Array.isArray(raw)) {
    candidates = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          candidates = parsed;
        } else {
          candidates = trimmed.split(/[,;\n]+/);
        }
      } catch {
        candidates = trimmed.split(/[,;\n]+/);
      }
    } else {
      candidates = trimmed.split(/[,;\n]+/);
    }
  } else {
    candidates = [String(raw)];
  }

  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of candidates) {
    const clean = String(item ?? '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
  }
  return result;
}

/**
 * Serializes bound device IDs into a compact, backward-compatible string:
 * 0 devices -> "", 1 device -> "DEV-AAA", 2 devices -> "DEV-AAA,DEV-BBB".
 */
export function serializeBoundDeviceIds(deviceIds: string[]): string {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const id of deviceIds) {
    const clean = String(id ?? '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      normalized.push(clean);
    }
  }
  return normalized.join(',');
}

export interface DeviceBindingEvaluation {
  allowed: boolean;
  needsBind: boolean;
  boundDevices: string[];
  nextBoundDevices: string[];
  nextBoundString: string;
}

/**
 * Evaluates whether `clientDeviceId` is allowed to access an account whose stored
 * `boundDeviceId` may contain 0..MAX_BOUND_DEVICES bound device IDs.
 */
export function evaluateDeviceBinding(
  rawBound: unknown,
  clientDeviceId: string,
  maxDevices = MAX_BOUND_DEVICES
): DeviceBindingEvaluation {
  const boundDevices = parseBoundDeviceIds(rawBound);
  const cleanClient = clientDeviceId.trim();

  if (!cleanClient) {
    return {
      allowed: true,
      needsBind: false,
      boundDevices,
      nextBoundDevices: boundDevices,
      nextBoundString: serializeBoundDeviceIds(boundDevices),
    };
  }

  if (boundDevices.includes(cleanClient)) {
    return {
      allowed: true,
      needsBind: false,
      boundDevices,
      nextBoundDevices: boundDevices,
      nextBoundString: serializeBoundDeviceIds(boundDevices),
    };
  }

  if (boundDevices.length < maxDevices) {
    const nextBoundDevices = [...boundDevices, cleanClient];
    return {
      allowed: true,
      needsBind: true,
      boundDevices,
      nextBoundDevices,
      nextBoundString: serializeBoundDeviceIds(nextBoundDevices),
    };
  }

  return {
    allowed: false,
    needsBind: false,
    boundDevices,
    nextBoundDevices: boundDevices,
    nextBoundString: serializeBoundDeviceIds(boundDevices),
  };
}

const SESSION_SEAL_DOMAIN = 'HSK1-EN-SESSION-V2';
const REGISTRY_SEAL_DOMAIN = 'HSK1-EN-REGISTRY-V2';

let cachedCompositeFingerprint: string | null = null;

function fnv1a32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function computeDeterministicHex64(input: string): string {
  const high = fnv1a32(input, 0x811c9dc5);
  const reversed = input.split('').reverse().join('');
  const low = fnv1a32(`${reversed}|${input.length}`, 0x9e3779b1);
  return `${high.toString(16).padStart(8, '0')}${low.toString(16).padStart(8, '0')}`.toUpperCase();
}

function computeKeyedMacHex(canonicalPayload: string, deviceFingerprint: string, domain: string): string {
  const material = `${domain}|${deviceFingerprint}|${canonicalPayload}`;
  const h1 = fnv1a32(material, 0x811c9dc5);
  const h2 = fnv1a32(`${material}|${h1.toString(16)}`, 0x9e3779b1);
  const h3 = fnv1a32(`${deviceFingerprint}|${canonicalPayload.split('').reverse().join('')}|${h2.toString(16)}`, 0x517cc1b7);
  return (
    h1.toString(16).padStart(8, '0') +
    h2.toString(16).padStart(8, '0') +
    h3.toString(16).padStart(8, '0')
  ).toUpperCase();
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function computeCanvasHash(): string {
  if (typeof document === 'undefined') return 'no-dom';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 220;
    canvas.height = 44;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 'no-2d';

    ctx.textBaseline = 'top';
    ctx.font = '14px "Arial", sans-serif';
    ctx.fillStyle = '#F9F6F0';
    ctx.fillRect(0, 0, 220, 44);
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(6, 6, 36, 18);
    ctx.fillStyle = '#1C1917';
    ctx.fillText('HSK1-FP-v1', 48, 8);
    ctx.strokeStyle = 'rgba(21, 128, 61, 0.75)';
    ctx.beginPath();
    ctx.arc(24, 28, 10, 0, Math.PI * 1.5);
    ctx.stroke();

    const dataUrl = canvas.toDataURL();
    if (!dataUrl) return 'empty-canvas';
    return computeDeterministicHex64(dataUrl);
  } catch {
    return 'canvas-blocked';
  }
}

function getScreenDimensionsSignal(): string {
  if (typeof window === 'undefined' || !window.screen) return '0x0x0';
  const width = Number(window.screen.width) || 0;
  const height = Number(window.screen.height) || 0;
  const colorDepth = Number(window.screen.colorDepth) || 0;
  return `${width}x${height}x${colorDepth}`;
}

function getPlatformSignal(): string {
  if (typeof navigator === 'undefined') return 'unknown';
  const navWithUaData = navigator as Navigator & {
    userAgentData?: { platform?: string };
  };
  const platform =
    (typeof navigator.platform === 'string' && navigator.platform.trim()) ||
    (typeof navWithUaData.userAgentData?.platform === 'string' &&
      navWithUaData.userAgentData.platform.trim()) ||
    'unknown';
  return platform;
}

function getTimezoneSignal(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && tz.trim()) return tz.trim();
  } catch {
    // Fallback to UTC offset below
  }
  return `offset:${new Date().getTimezoneOffset()}`;
}

/**
 * Generates a deterministic Composite Device Fingerprint combining:
 * 1. Screen dimensions (`width x height x colorDepth`)
 * 2. Operating system / browser platform
 * 3. System timezone
 * 4. Lightweight HTML5 canvas rendering hash
 */
export function computeCompositeDeviceFingerprint(): string {
  if (typeof window === 'undefined') return 'DEV-SSR';
  if (cachedCompositeFingerprint) return cachedCompositeFingerprint;

  const components = [
    getScreenDimensionsSignal(),
    getPlatformSignal(),
    getTimezoneSignal(),
    computeCanvasHash(),
  ];

  const digest = computeDeterministicHex64(components.join('|'));
  const fingerprint = `DEV-${digest}`;
  cachedCompositeFingerprint = fingerprint;

  try {
    localStorage.setItem(CLIENT_DEVICE_ID_KEY, fingerprint);
  } catch {
    // Ignore storage errors
  }

  return fingerprint;
}

export function getOrCreateClientDeviceId(): string {
  return computeCompositeDeviceFingerprint();
}

export interface SealedStudentSessionEnvelope {
  v: 2;
  fp: string;
  iat: number;
  student: {
    id: string;
    name: string;
    code: string;
    unlockedAccess: {
      chapters: number[];
      intlMocks: number[];
      arabicMocks: number[];
      patterns: number[];
    };
    boundDeviceId: string;
  };
  sig: string;
}

function buildCanonicalSessionPayload(
  iat: number,
  student: SealedStudentSessionEnvelope['student']
): string {
  return [
    String(iat),
    student.id,
    student.name,
    student.code,
    student.unlockedAccess.chapters.join(','),
    student.boundDeviceId,
  ].join('|');
}

/**
 * Seals a verified Student session in localStorage bound directly to the current
 * Composite Device Fingerprint so localStorage tampering or session copying fails validation.
 */
export function sealStudentSession(student: {
  id: string;
  name: string;
  code: string;
  unlockedAccess?: UnlockedAccess;
  boundDeviceId?: string;
}): string {
  const fp = getOrCreateClientDeviceId();
  const normalizedAccess = parseUnlockedAccess(student.unlockedAccess);
  const evaluation = evaluateDeviceBinding(student.boundDeviceId, fp);
  const boundDeviceId = evaluation.nextBoundString || fp;
  const iat = Date.now();

  const canonicalStudent: SealedStudentSessionEnvelope['student'] = {
    id: String(student.id).trim(),
    name: String(student.name).trim(),
    code: String(student.code).trim(),
    unlockedAccess: {
      chapters: [...normalizedAccess.chapters],
      intlMocks: [],
      arabicMocks: [],
      patterns: [],
    },
    boundDeviceId,
  };

  const sig = computeKeyedMacHex(
    buildCanonicalSessionPayload(iat, canonicalStudent),
    fp,
    SESSION_SEAL_DOMAIN
  );

  const envelope: SealedStudentSessionEnvelope = {
    v: 2,
    fp,
    iat,
    student: canonicalStudent,
    sig,
  };

  return JSON.stringify(envelope);
}

/**
 * Verifies and unseals a stored student session envelope against the live
 * Composite Device Fingerprint and integrity signature.
 * Returns null if missing, copied from another device, or tampered with in DevTools.
 */
export function unsealStudentSession(raw: string | null | undefined): {
  id: string;
  name: string;
  code: string;
  unlockedAccess: UnlockedAccess;
  boundDeviceId: string;
} | null {
  if (!raw || typeof raw !== 'string') return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const env = parsed as Partial<SealedStudentSessionEnvelope>;
  if (
    env.v !== 2 ||
    typeof env.fp !== 'string' ||
    typeof env.iat !== 'number' ||
    !Number.isFinite(env.iat) ||
    typeof env.sig !== 'string' ||
    !env.student ||
    typeof env.student !== 'object'
  ) {
    return null;
  }

  const currentFp = getOrCreateClientDeviceId();
  if (!constantTimeEquals(env.fp.trim(), currentFp)) {
    return null;
  }

  const rawStudent = env.student as Partial<SealedStudentSessionEnvelope['student']>;
  const id = typeof rawStudent.id === 'string' ? rawStudent.id.trim() : '';
  const name = typeof rawStudent.name === 'string' ? rawStudent.name.trim() : '';
  const code = typeof rawStudent.code === 'string' ? rawStudent.code.trim() : '';
  if (!id || !name || !code) return null;

  const normalizedAccess = parseUnlockedAccess(rawStudent.unlockedAccess);
  const boundDeviceId = serializeBoundDeviceIds(parseBoundDeviceIds(rawStudent.boundDeviceId));

  const canonicalStudent: SealedStudentSessionEnvelope['student'] = {
    id,
    name,
    code,
    unlockedAccess: {
      chapters: [...normalizedAccess.chapters],
      intlMocks: [],
      arabicMocks: [],
      patterns: [],
    },
    boundDeviceId,
  };

  const expectedSig = computeKeyedMacHex(
    buildCanonicalSessionPayload(env.iat, canonicalStudent),
    currentFp,
    SESSION_SEAL_DOMAIN
  );
  if (!constantTimeEquals(env.sig.trim().toUpperCase(), expectedSig)) {
    return null;
  }

  if (boundDeviceId) {
    const bindingCheck = evaluateDeviceBinding(boundDeviceId, currentFp);
    if (!bindingCheck.allowed) {
      return null;
    }
  }

  return {
    id: canonicalStudent.id,
    name: canonicalStudent.name,
    code: canonicalStudent.code,
    unlockedAccess: {
      chapters: Object.freeze([...canonicalStudent.unlockedAccess.chapters]) as number[],
      intlMocks: [],
      arabicMocks: [],
      patterns: [],
    },
    boundDeviceId: canonicalStudent.boundDeviceId,
  };
}

/**
 * Signs and verifies locally cached student registry entries so DevTools edits to
 * `unlockedAccess` in localStorage cannot escalate chapter permissions offline.
 */
export function signLocalRegistryRecord(params: {
  studentId: string;
  studentCode: string;
  unlockedAccess: UnlockedAccess;
  boundDeviceId: string;
}): string {
  const fp = getOrCreateClientDeviceId();
  const normalizedAccess = parseUnlockedAccess(params.unlockedAccess);
  const normalizedBound = serializeBoundDeviceIds(parseBoundDeviceIds(params.boundDeviceId));
  const payload = [
    params.studentId.trim().toLowerCase(),
    params.studentCode.trim().toLowerCase(),
    normalizedAccess.chapters.join(','),
    normalizedBound,
  ].join('|');
  return computeKeyedMacHex(payload, fp, REGISTRY_SEAL_DOMAIN);
}

export function verifyLocalRegistryRecord(params: {
  studentId: string;
  studentCode: string;
  unlockedAccess: UnlockedAccess;
  boundDeviceId: string;
  accessSig: unknown;
}): boolean {
  if (typeof params.accessSig !== 'string' || !params.accessSig.trim()) return false;
  const expected = signLocalRegistryRecord({
    studentId: params.studentId,
    studentCode: params.studentCode,
    unlockedAccess: params.unlockedAccess,
    boundDeviceId: params.boundDeviceId,
  });
  return constantTimeEquals(params.accessSig.trim().toUpperCase(), expected);
}
