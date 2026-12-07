/**
 * Google Apps Script (Code.gs) — HSK 3.0 Level 1 Practice Portal
 *
 * Deployment steps for your English Google Sheet:
 * 1. Open your Google Sheet > Extensions > Apps Script.
 * 2. Paste this entire file into Code.gs and click Save.
 * 3. Click Deploy > New deployment (or Manage deployments > Edit > New version) > Web app.
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Copy the Web App URL into `src/config/appConfig.ts` (or `VITE_SHEETS_WEB_APP_URL`)
 *    and `public/teacher-dashboard.html`.
 *
 * Tabs managed automatically in this Google Sheet:
 * - Main Students/Access tab (existing sheet, 15 columns; Column 14 JSON permissions & Column 15 device lock untouched)
 * - `Results`:  ['ts', 'code', 'name', 'lesson', 'activity', 'kind', 'correct', 'total', 'pct', 'duration_ms', 'device']
 * - `Exams`:    ['ts', 'code', 'name', 'exam_type', 'exam_title', 'chapters_scope', 'score', 'total', 'pct', 'duration_ms', 'device']
 * - `WrongLog`: ['ts', 'code', 'name', 'lesson', 'activity', 'question', 'user_answer', 'correct_answer']
 *
 * Note: Uses PropertiesService.getScriptProperties() to store the global Teacher Broadcast
 * (`getBroadcast` / `setBroadcast`) without touching student rows.
 */

/**
 * Configurable Teacher Master Password (`TEACHER_KEY`).
 * Change this value before deploying your Google Apps Script Web App,
 * or optionally set a Script Property named `TEACHER_MASTER_KEY` to override it.
 */
var TEACHER_KEY = 'EBRX';

var TEACHER_KEY_PROPERTY = 'TEACHER_MASTER_KEY';
var BROADCAST_PROPERTY_KEY = 'TEACHER_BROADCAST_JSON';
var PORTAL_SETTINGS_PROPERTY_KEY = 'PORTAL_SETTINGS_JSON';
var DEFAULT_INITIAL_ALLOWED_CHAPTERS = [1];

var STUDENTS_HEADERS = [
  'studentId',
  'studentName',
  'studentCode',
  'totalSolved',
  'correctCount',
  'wrongCount',
  'accuracyPercent',
  'activeMinutes',
  'overallProgressPercent',
  'lastActive',
  'chaptersBreakdown',
  'hskMockResults',
  'hskPatternStats',
  'unlockedAccess',
  'boundDeviceId',
  'status'
];

var TAB_RESULTS = 'Results';
var TAB_EXAMS = 'Exams';
var TAB_WRONG_LOG = 'WrongLog';
var TAB_CURRICULUM = 'Curriculum';

var CURRICULUM_HEADERS = ['chapter', 'payload_json'];

var RESULTS_HEADERS = [
  'ts',
  'code',
  'name',
  'lesson',
  'activity',
  'kind',
  'correct',
  'total',
  'pct',
  'duration_ms',
  'device'
];

var EXAMS_HEADERS = [
  'ts',
  'code',
  'name',
  'exam_type',
  'exam_title',
  'chapters_scope',
  'score',
  'total',
  'pct',
  'duration_ms',
  'device'
];

var WRONG_LOG_HEADERS = [
  'ts',
  'code',
  'name',
  'lesson',
  'activity',
  'question',
  'user_answer',
  'correct_answer'
];

var MAX_WRONG_ROWS_PER_REQUEST = 400;
var MAX_ANALYTICS_GET_ROWS = 2000;
var MAX_BOUND_DEVICES = 2;

/**
 * Parses a stored `boundDeviceId` cell (empty, single ID, comma-separated IDs, or array)
 * into a deduplicated array of device IDs.
 */
function parseBoundDeviceIds_(raw) {
  if (raw === null || raw === undefined || raw === '') return [];
  var parts = [];
  if (Array.isArray(raw)) {
    parts = raw;
  } else {
    var str = String(raw).trim();
    if (!str) return [];
    if (str.charAt(0) === '[') {
      try {
        var parsed = JSON.parse(str);
        if (Array.isArray(parsed)) {
          parts = parsed;
        } else {
          parts = str.split(/[,;\n]+/);
        }
      } catch (eArr) {
        parts = str.split(/[,;\n]+/);
      }
    } else {
      parts = str.split(/[,;\n]+/);
    }
  }
  var seen = {};
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var id = String(parts[i] || '').trim();
    if (id && !seen[id]) {
      seen[id] = true;
      out.push(id);
    }
  }
  return out;
}

function serializeBoundDeviceIds_(list) {
  var normalized = parseBoundDeviceIds_(list);
  return normalized.join(',');
}

function getPortalSettings_() {
  var fallback = {
    selfRegistrationEnabled: true,
    updatedAt: ''
  };
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(PORTAL_SETTINGS_PROPERTY_KEY);
    if (!raw) return fallback;
    var parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return {
        selfRegistrationEnabled: parsed.selfRegistrationEnabled !== false,
        updatedAt: String(parsed.updatedAt || '')
      };
    }
  } catch (eSettings) {
    // Return default settings
  }
  return fallback;
}

function normalizeCodeCompact_(codeVal) {
  return String(codeVal || '').trim().replace(/\s+/g, '').toLowerCase();
}

function normalizeName_(nameVal) {
  return String(nameVal || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeStudentStatus_(statusVal) {
  var raw = String(statusVal === null || statusVal === undefined ? '' : statusVal).trim();
  if (!raw) return 'Active';
  var lower = raw.toLowerCase();
  if (lower === 'active') return 'Active';
  if (lower === 'banned' || lower === 'ban') return 'Banned';
  if (lower === 'inactive' || lower === 'suspended' || lower === 'disabled') return 'Inactive';
  return raw;
}

function constantTimeEquals_(a, b) {
  var strA = String(a || '');
  var strB = String(b || '');
  if (strA.length !== strB.length) return false;
  var diff = 0;
  for (var i = 0; i < strA.length; i++) {
    diff |= strA.charCodeAt(i) ^ strB.charCodeAt(i);
  }
  return diff === 0;
}

function getEffectiveTeacherKey_() {
  try {
    var propKey = PropertiesService.getScriptProperties().getProperty(TEACHER_KEY_PROPERTY);
    if (propKey && String(propKey).trim()) {
      return String(propKey).trim();
    }
  } catch (eProp) {
    // Fallback to configured TEACHER_KEY constant
  }
  return String(TEACHER_KEY || '').trim();
}

function isTeacherAuthorized_(suppliedKey) {
  var expected = getEffectiveTeacherKey_();
  var provided = String(suppliedKey === null || suppliedKey === undefined ? '' : suppliedKey).trim();
  if (!expected || !provided) return false;
  return constantTimeEquals_(provided, expected);
}

function jsonOutput_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function unauthorizedTeacherResponse_(includeEmptyLists) {
  var body = {
    ok: false,
    unauthorized: true,
    error: 'Unauthorized: Valid teacherKey is required.'
  };
  if (includeEmptyLists) {
    body.students = [];
    body.results = [];
    body.exams = [];
    body.wrongLog = [];
  }
  return jsonOutput_(body);
}

function ensureStudentsHeaders_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(STUDENTS_HEADERS);
    return;
  }
  var lastCol = sheet.getLastColumn();
  if (lastCol < STUDENTS_HEADERS.length) {
    for (var col = lastCol + 1; col <= STUDENTS_HEADERS.length; col++) {
      sheet.getRange(1, col).setValue(STUDENTS_HEADERS[col - 1]);
    }
  }
}

function parseAccessCell_(rawAccess) {
  var fallback = {
    chapters: DEFAULT_INITIAL_ALLOWED_CHAPTERS.slice(),
    intlMocks: [],
    arabicMocks: [],
    patterns: []
  };
  if (!rawAccess) return fallback;
  var obj = rawAccess;
  if (typeof rawAccess === 'string') {
    var trimmed = rawAccess.trim();
    if (!trimmed) return fallback;
    try {
      obj = JSON.parse(trimmed);
    } catch (eParse) {
      return fallback;
    }
  }
  if (!obj || typeof obj !== 'object') return fallback;
  var chapters = [];
  if (typeof obj.chapters === 'string' && obj.chapters.trim().toUpperCase() === 'ALL') {
    for (var c = 1; c <= 15; c++) chapters.push(c);
  } else if (Array.isArray(obj.chapters)) {
    var seen = {};
    for (var i = 0; i < obj.chapters.length; i++) {
      var n = Number(obj.chapters[i]);
      if (n >= 1 && n <= 15 && Math.floor(n) === n && !seen[n]) {
        seen[n] = true;
        chapters.push(n);
      }
    }
    chapters.sort(function (a, b) { return a - b; });
  } else {
    chapters = DEFAULT_INITIAL_ALLOWED_CHAPTERS.slice();
  }
  return {
    chapters: chapters,
    intlMocks: [],
    arabicMocks: [],
    patterns: []
  };
}

function findStudentRowByIdOrCode_(existingRows, idVal, codeVal) {
  var targetId = String(idVal || '').trim();
  var targetIdCompact = normalizeCodeCompact_(idVal);
  var targetCodeCompact = normalizeCodeCompact_(codeVal);
  for (var idx = 1; idx < existingRows.length; idx++) {
    var rId = String(existingRows[idx][0] || '').trim();
    var rIdCompact = normalizeCodeCompact_(rId);
    var rCodeCompact = normalizeCodeCompact_(existingRows[idx][2]);
    if (
      (targetId && rId === targetId) ||
      (targetIdCompact && (rIdCompact === targetIdCompact || rCodeCompact === targetIdCompact)) ||
      (targetCodeCompact && (rCodeCompact === targetCodeCompact || rIdCompact === targetCodeCompact))
    ) {
      return idx + 1;
    }
  }
  return -1;
}

function handleStudentLogin_(ss, nameInput, codeInput, deviceIdInput, requireNameMatch) {
  var cleanName = normalizeName_(nameInput);
  var cleanCode = normalizeCodeCompact_(codeInput);
  var cleanDevice = String(deviceIdInput || '').trim();

  if (!cleanCode) {
    return {
      ok: false,
      notFound: true,
      error: 'Please enter your access code.'
    };
  }
  if (requireNameMatch && !cleanName) {
    return {
      ok: false,
      notFound: true,
      error: 'Please enter both your student name and access code.'
    };
  }
  if (!cleanDevice) {
    return {
      ok: false,
      deviceLocked: true,
      error: 'Missing device fingerprint. Please refresh the page and try again.'
    };
  }

  var sheet = getStudentsSheet(ss);
  ensureStudentsHeaders_(sheet);
  var existingRows = sheet.getDataRange().getValues();
  var matchedIdx = -1;

  for (var idx = 1; idx < existingRows.length; idx++) {
    var row = existingRows[idx];
    var rId = String(row[0] || '').trim();
    var rName = String(row[1] || '').trim();
    var rCode = String(row[2] || '').trim();
    if (!rCode && !rId) continue;

    var codeMatches =
      normalizeCodeCompact_(rCode) === cleanCode || normalizeCodeCompact_(rId) === cleanCode;
    if (!codeMatches) continue;

    if (requireNameMatch) {
      var nameMatches =
        normalizeName_(rName) === cleanName || normalizeName_(rId) === cleanName;
      if (!nameMatches) continue;
    }

    matchedIdx = idx;
    break;
  }

  if (matchedIdx === -1) {
    return {
      ok: false,
      notFound: true,
      error: 'Invalid student name or access code.'
    };
  }

  var matchedRow = existingRows[matchedIdx];
  var rowNumber = matchedIdx + 1;
  var statusVal = normalizeStudentStatus_(matchedRow[15]);

  if (statusVal !== 'Active') {
    return {
      ok: false,
      banned: true,
      status: statusVal,
      error: 'This student account is currently suspended or deactivated. Please contact your instructor.'
    };
  }

  var boundDevices = parseBoundDeviceIds_(matchedRow[14]);
  if (boundDevices.indexOf(cleanDevice) === -1) {
    if (boundDevices.length >= MAX_BOUND_DEVICES) {
      return {
        ok: false,
        deviceLocked: true,
        maxDevices: MAX_BOUND_DEVICES,
        error:
          'This access code has reached the maximum limit of ' +
          MAX_BOUND_DEVICES +
          ' bound devices. Please contact your instructor to reset your device bindings.'
      };
    }
    boundDevices.push(cleanDevice);
    var updatedBoundStr = serializeBoundDeviceIds_(boundDevices);
    sheet.getRange(rowNumber, 15).setValue(updatedBoundStr);
  }

  var finalBoundStr = serializeBoundDeviceIds_(boundDevices);
  var parsedAccess = parseAccessCell_(matchedRow[13]);

  return {
    ok: true,
    status: 'Active',
    unlockedAccess: parsedAccess,
    allowedChapters: parsedAccess.chapters.slice(),
    boundDeviceId: finalBoundStr,
    boundDevices: boundDevices,
    student: {
      studentId: String(matchedRow[0] || matchedRow[2] || ''),
      studentName: String(matchedRow[1] || ''),
      studentCode: String(matchedRow[2] || ''),
      status: 'Active',
      unlockedAccess: parsedAccess,
      allowedChapters: parsedAccess.chapters.slice(),
      boundDeviceId: finalBoundStr,
      boundDevices: boundDevices
    }
  };
}

/**
 * Verifies that an incoming score/exam/progress submission comes from an existing
 * student whose status is 'Active' AND whose deviceId matches a bound device in Column 15.
 */
function verifyActiveStudentSubmission_(existingRows, codeInput, deviceInput) {
  var compactCode = normalizeCodeCompact_(codeInput);
  var cleanDevice = String(deviceInput || '').trim();

  if (!compactCode || !cleanDevice) {
    return {
      ok: false,
      unauthorized: true,
      error: 'Rejected: missing student code or bound device fingerprint.'
    };
  }

  var rowIdx = findStudentRowByIdOrCode_(existingRows, '', codeInput);
  if (rowIdx <= 1) {
    return {
      ok: false,
      unauthorized: true,
      error: 'Rejected: unrecognized student code.'
    };
  }

  var row = existingRows[rowIdx - 1];
  var statusVal = normalizeStudentStatus_(row[15]);
  if (statusVal !== 'Active') {
    return {
      ok: false,
      banned: true,
      unauthorized: true,
      error: 'Rejected: student account is not Active.'
    };
  }

  var boundDevices = parseBoundDeviceIds_(row[14]);
  if (boundDevices.indexOf(cleanDevice) === -1) {
    return {
      ok: false,
      deviceMismatch: true,
      unauthorized: true,
      error: 'Rejected: device fingerprint is not bound to this student code.'
    };
  }

  return {
    ok: true,
    rowIndex: rowIdx,
    row: row
  };
}

function collectSubmissionIdentityPairs_(payload) {
  var pairs = [];
  var fallbackCode = payload.code || payload.studentCode || '';
  var fallbackDevice = payload.device || payload.deviceId || '';
  if (fallbackCode || fallbackDevice) {
    pairs.push({ code: fallbackCode, device: fallbackDevice });
  }
  if (payload.resultEntry && typeof payload.resultEntry === 'object') {
    pairs.push({
      code: payload.resultEntry.code || payload.resultEntry.studentCode || fallbackCode,
      device: payload.resultEntry.device || payload.resultEntry.deviceId || fallbackDevice
    });
  }
  if (payload.examEntry && typeof payload.examEntry === 'object') {
    pairs.push({
      code: payload.examEntry.code || payload.examEntry.studentCode || fallbackCode,
      device: payload.examEntry.device || payload.examEntry.deviceId || fallbackDevice
    });
  }
  if (Array.isArray(payload.results)) {
    for (var i = 0; i < payload.results.length; i++) {
      var r = payload.results[i];
      if (r && typeof r === 'object') {
        pairs.push({
          code: r.code || r.studentCode || fallbackCode,
          device: r.device || r.deviceId || fallbackDevice
        });
      }
    }
  }
  if (Array.isArray(payload.exams)) {
    for (var j = 0; j < payload.exams.length; j++) {
      var x = payload.exams[j];
      if (x && typeof x === 'object') {
        pairs.push({
          code: x.code || x.studentCode || fallbackCode,
          device: x.device || x.deviceId || fallbackDevice
        });
      }
    }
  }
  return pairs;
}

function verifyAllSubmissionPairs_(existingRows, payload) {
  var pairs = collectSubmissionIdentityPairs_(payload);
  if (pairs.length === 0) {
    return {
      ok: false,
      unauthorized: true,
      error: 'Rejected: missing student code and bound device fingerprint.'
    };
  }
  var checked = {};
  for (var i = 0; i < pairs.length; i++) {
    var c = normalizeCodeCompact_(pairs[i].code);
    var d = String(pairs[i].device || '').trim();
    var cacheKey = c + '::' + d;
    if (checked[cacheKey]) continue;
    var verdict = verifyActiveStudentSubmission_(existingRows, pairs[i].code, pairs[i].device);
    if (!verdict.ok) {
      return verdict;
    }
    checked[cacheKey] = true;
  }
  return { ok: true };
}

/**
 * Resolves the main Students/Access sheet without ever accidentally picking
 * one of the 3 analytics tabs (`Results`, `Exams`, `WrongLog`).
 */
function getStudentsSheet(ss) {
  var analyticsTabNames = {};
  analyticsTabNames[TAB_RESULTS] = true;
  analyticsTabNames[TAB_EXAMS] = true;
  analyticsTabNames[TAB_WRONG_LOG] = true;
  analyticsTabNames[TAB_CURRICULUM] = true;

  var sheets = ss.getSheets();
  // 1) Prefer an existing non-analytics sheet whose A1 header is 'studentId'
  for (var i = 0; i < sheets.length; i++) {
    var sh = sheets[i];
    if (analyticsTabNames[sh.getName()]) continue;
    if (sh.getLastRow() > 0) {
      var firstCell = String(sh.getRange(1, 1).getValue() || '').trim();
      if (firstCell === 'studentId') {
        return sh;
      }
    }
  }
  // 2) Otherwise return the first sheet that is not one of the 3 analytics tabs
  for (var j = 0; j < sheets.length; j++) {
    if (!analyticsTabNames[sheets[j].getName()]) {
      return sheets[j];
    }
  }
  return ss.getActiveSheet();
}

/**
 * Auto-creates a logging tab if missing and guarantees its exact header row.
 */
function ensureAnalyticsSheet(ss, tabName, headers) {
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) {
    sheet = ss.insertSheet(tabName);
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    return sheet;
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() < headers.length) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
  return sheet;
}

function ensureCurriculumSheet_(ss) {
  return ensureAnalyticsSheet(ss, TAB_CURRICULUM, CURRICULUM_HEADERS);
}

function ensureAllAnalyticsSheets(ss) {
  return {
    resultsSheet: ensureAnalyticsSheet(ss, TAB_RESULTS, RESULTS_HEADERS),
    examsSheet: ensureAnalyticsSheet(ss, TAB_EXAMS, EXAMS_HEADERS),
    wrongLogSheet: ensureAnalyticsSheet(ss, TAB_WRONG_LOG, WRONG_LOG_HEADERS),
    curriculumSheet: ensureCurriculumSheet_(ss)
  };
}

function getCurriculumStatus_(ss) {
  var sheet = ensureCurriculumSheet_(ss);
  var values = sheet.getDataRange().getValues();
  var seededChapters = [];
  var seen = {};
  for (var i = 1; i < values.length; i++) {
    var chNum = Number(values[i][0]);
    var rawJson = String(values[i][1] || '').trim();
    if (chNum >= 1 && chNum <= 15 && Math.floor(chNum) === chNum && rawJson && !seen[chNum]) {
      seen[chNum] = true;
      seededChapters.push(chNum);
    }
  }
  seededChapters.sort(function (a, b) { return a - b; });
  return {
    seededCount: seededChapters.length,
    totalChapters: 15,
    seededChapters: seededChapters
  };
}

function handleSeedCurriculum_(ss, data) {
  var sheet = ensureCurriculumSheet_(ss);
  var rawList = [];

  if (Array.isArray(data.chapters)) {
    rawList = data.chapters;
  } else if (data.chapter !== undefined || data.id !== undefined) {
    rawList = [data];
  }

  if (!rawList.length) {
    return { ok: false, error: 'No curriculum chapters provided.' };
  }

  var existingValues = sheet.getDataRange().getValues();
  var chapterRowMap = {};
  for (var i = 1; i < existingValues.length; i++) {
    var existingNum = Number(existingValues[i][0]);
    if (existingNum >= 1 && existingNum <= 15 && Math.floor(existingNum) === existingNum) {
      chapterRowMap[existingNum] = i + 1;
    }
  }

  var syncedChapters = [];
  for (var k = 0; k < rawList.length; k++) {
    var item = rawList[k];
    if (!item || typeof item !== 'object') continue;

    var chNum = Number(item.chapter !== undefined ? item.chapter : item.id);
    if (isNaN(chNum) || chNum < 1 || chNum > 15 || Math.floor(chNum) !== chNum) {
      continue;
    }

    var payloadObj = null;
    if (item.payload_json !== undefined) {
      if (typeof item.payload_json === 'string') {
        try {
          payloadObj = JSON.parse(item.payload_json);
        } catch (eJson) {
          payloadObj = null;
        }
      } else if (item.payload_json && typeof item.payload_json === 'object') {
        payloadObj = item.payload_json;
      }
    } else if (item.payload !== undefined) {
      if (typeof item.payload === 'string') {
        try {
          payloadObj = JSON.parse(item.payload);
        } catch (eJson2) {
          payloadObj = null;
        }
      } else if (item.payload && typeof item.payload === 'object') {
        payloadObj = item.payload;
      }
    } else {
      payloadObj = item;
    }

    if (!payloadObj || typeof payloadObj !== 'object') continue;
    if (!Array.isArray(payloadObj.vocab) || !Array.isArray(payloadObj.sentences)) continue;

    var cleanPayload = {
      id: chNum,
      chineseNumeral: String(payloadObj.chineseNumeral || ''),
      titleAr: String(payloadObj.titleAr || ('Chapter ' + chNum)),
      subtitleAr: String(payloadObj.subtitleAr || ''),
      vocab: payloadObj.vocab,
      sentences: payloadObj.sentences
    };
    var serialized = JSON.stringify(cleanPayload);

    if (chapterRowMap[chNum]) {
      var targetRow = chapterRowMap[chNum];
      sheet.getRange(targetRow, 1, 1, 2).setValues([[chNum, serialized]]);
    } else {
      sheet.appendRow([chNum, serialized]);
      chapterRowMap[chNum] = sheet.getLastRow();
    }
    syncedChapters.push(chNum);
  }

  syncedChapters.sort(function (a, b) { return a - b; });
  return {
    ok: syncedChapters.length > 0,
    seededCount: syncedChapters.length,
    chapters: syncedChapters,
    curriculumStatus: getCurriculumStatus_(ss)
  };
}

function handleGetLesson_(ss, nameInput, codeInput, deviceIdInput, chapterInput) {
  var chapterNum = Number(chapterInput);
  if (isNaN(chapterNum) || chapterNum < 1 || chapterNum > 15 || Math.floor(chapterNum) !== chapterNum) {
    return {
      ok: false,
      invalidChapter: true,
      error: 'Invalid chapter number requested.'
    };
  }

  var cleanName = normalizeName_(nameInput);
  var cleanCode = normalizeCodeCompact_(codeInput);
  var cleanDevice = String(deviceIdInput || '').trim();

  if (!cleanName || !cleanCode) {
    return {
      ok: false,
      unauthorized: true,
      error: 'Student name and access code are required.'
    };
  }
  if (!cleanDevice) {
    return {
      ok: false,
      deviceMismatch: true,
      unauthorized: true,
      error: 'Missing device fingerprint. Please refresh the page and try again.'
    };
  }

  var studentsSheet = getStudentsSheet(ss);
  ensureStudentsHeaders_(studentsSheet);
  var studentRows = studentsSheet.getDataRange().getValues();
  var matchedRow = null;

  for (var idx = 1; idx < studentRows.length; idx++) {
    var row = studentRows[idx];
    var rId = String(row[0] || '').trim();
    var rName = String(row[1] || '').trim();
    var rCode = String(row[2] || '').trim();
    if (!rCode && !rId) continue;

    var codeMatches =
      normalizeCodeCompact_(rCode) === cleanCode || normalizeCodeCompact_(rId) === cleanCode;
    if (!codeMatches) continue;

    var nameMatches =
      normalizeName_(rName) === cleanName || normalizeName_(rId) === cleanName;
    if (!nameMatches) continue;

    matchedRow = row;
    break;
  }

  if (!matchedRow) {
    return {
      ok: false,
      notFound: true,
      unauthorized: true,
      error: 'Invalid student name or access code.'
    };
  }

  var statusVal = normalizeStudentStatus_(matchedRow[15]);
  if (statusVal !== 'Active') {
    return {
      ok: false,
      banned: true,
      unauthorized: true,
      status: statusVal,
      error: 'This student account is currently suspended or deactivated. Please contact your instructor.'
    };
  }

  var boundDevices = parseBoundDeviceIds_(matchedRow[14]);
  if (boundDevices.indexOf(cleanDevice) === -1) {
    return {
      ok: false,
      deviceMismatch: true,
      unauthorized: true,
      error: 'Rejected: device fingerprint is not bound to this student account.'
    };
  }

  var parsedAccess = parseAccessCell_(matchedRow[13]);
  if (parsedAccess.chapters.indexOf(chapterNum) === -1) {
    return {
      ok: false,
      locked: true,
      unauthorized: true,
      allowedChapters: parsedAccess.chapters.slice(),
      error: 'Access denied: Chapter ' + chapterNum + ' is not unlocked for your account.'
    };
  }

  var currSheet = ensureCurriculumSheet_(ss);
  var currRows = currSheet.getDataRange().getValues();
  for (var r = 1; r < currRows.length; r++) {
    if (Number(currRows[r][0]) === chapterNum) {
      var rawPayload = String(currRows[r][1] || '').trim();
      if (!rawPayload) break;
      try {
        var lessonObj = JSON.parse(rawPayload);
        return {
          ok: true,
          chapter: chapterNum,
          lesson: lessonObj
        };
      } catch (eParseLesson) {
        return {
          ok: false,
          error: 'Corrupted curriculum payload on server for Chapter ' + chapterNum + '.'
        };
      }
    }
  }

  return {
    ok: false,
    notSeeded: true,
    error: 'Chapter ' + chapterNum + ' content has not been synced to the server yet. Please contact your instructor.'
  };
}

/**
 * Prevents spreadsheet formula injection and bounds text cell lengths safely.
 */
function sanitizeCellText(value, maxLen) {
  var limit = maxLen || 500;
  var str = value === null || value === undefined ? '' : String(value);
  str = str.replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ').trim();
  if (str.length > limit) {
    str = str.slice(0, limit);
  }
  if (str && /^[=+\-@\t]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function safeNonNegNumber(value, fallback) {
  var n = Number(value);
  if (isNaN(n) || !isFinite(n) || n < 0) {
    return fallback !== undefined ? fallback : 0;
  }
  return Math.round(n);
}

function safePercent(value, num, den) {
  if (value !== undefined && value !== null && value !== '') {
    var parsed = Number(value);
    if (!isNaN(parsed) && isFinite(parsed)) {
      return Math.max(0, Math.min(100, Math.round(parsed)));
    }
  }
  if (den > 0) {
    return Math.max(0, Math.min(100, Math.round((num / den) * 100)));
  }
  return 0;
}

function buildResultRow(entry, fallbackMeta) {
  var meta = fallbackMeta || {};
  var ts = sanitizeCellText(entry.ts || meta.ts || new Date().toISOString(), 64);
  var code = sanitizeCellText(entry.code || entry.studentCode || meta.code || '', 64);
  var name = sanitizeCellText(entry.name || entry.studentName || meta.name || '', 120);
  var lesson = sanitizeCellText(entry.lesson || '', 160);
  var activity = sanitizeCellText(entry.activity || '', 160);
  var kind = sanitizeCellText(entry.kind || 'drill', 64);
  var correct = safeNonNegNumber(entry.correct, 0);
  var total = safeNonNegNumber(entry.total, 0);
  var pct = safePercent(entry.pct, correct, total);
  var durationMs = safeNonNegNumber(entry.duration_ms !== undefined ? entry.duration_ms : entry.durationMs, 0);
  var device = sanitizeCellText(entry.device || entry.deviceId || meta.device || '', 120);

  return [ts, code, name, lesson, activity, kind, correct, total, pct, durationMs, device];
}

function buildExamRow(entry, fallbackMeta) {
  var meta = fallbackMeta || {};
  var ts = sanitizeCellText(entry.ts || meta.ts || new Date().toISOString(), 64);
  var code = sanitizeCellText(entry.code || entry.studentCode || meta.code || '', 64);
  var name = sanitizeCellText(entry.name || entry.studentName || meta.name || '', 120);
  var examType = sanitizeCellText(entry.exam_type || entry.examType || 'exam', 64);
  var examTitle = sanitizeCellText(entry.exam_title || entry.examTitle || '', 180);
  var chaptersScope = sanitizeCellText(entry.chapters_scope || entry.chaptersScope || '', 180);
  var score = safeNonNegNumber(entry.score, 0);
  var total = safeNonNegNumber(entry.total, 0);
  var pct = safePercent(entry.pct, score, total);
  var durationMs = safeNonNegNumber(entry.duration_ms !== undefined ? entry.duration_ms : entry.durationMs, 0);
  var device = sanitizeCellText(entry.device || entry.deviceId || meta.device || '', 120);

  return [ts, code, name, examType, examTitle, chaptersScope, score, total, pct, durationMs, device];
}

function buildWrongRow(entry, fallbackMeta) {
  var meta = fallbackMeta || {};
  var ts = sanitizeCellText(entry.ts || meta.ts || new Date().toISOString(), 64);
  var code = sanitizeCellText(entry.code || entry.studentCode || meta.code || '', 64);
  var name = sanitizeCellText(entry.name || entry.studentName || meta.name || '', 120);
  var lesson = sanitizeCellText(entry.lesson || meta.lesson || '', 160);
  var activity = sanitizeCellText(entry.activity || meta.activity || '', 160);
  var question = sanitizeCellText(entry.question || '', 400);
  var userAnswer = sanitizeCellText(entry.user_answer !== undefined ? entry.user_answer : entry.userAnswer, 300);
  var correctAnswer = sanitizeCellText(entry.correct_answer !== undefined ? entry.correct_answer : entry.correctAnswer, 300);

  return [ts, code, name, lesson, activity, question, userAnswer, correctAnswer];
}

function appendRowsBatch(sheet, rows) {
  if (!rows || rows.length === 0) return 0;
  var startRow = sheet.getLastRow() + 1;
  var numCols = rows[0].length;
  sheet.getRange(startRow, 1, rows.length, numCols).setValues(rows);
  return rows.length;
}

/**
 * Appends any granular analytics entries (results, exams, wrongLog) present on a payload
 * into their respective tabs without touching the Students sheet.
 */
function appendGranularAnalytics(ss, payload) {
  var counts = { results: 0, exams: 0, wrongLog: 0 };
  if (!payload || typeof payload !== 'object') return counts;

  var meta = {
    ts: payload.ts || payload.lastActive || new Date().toISOString(),
    code: payload.code || payload.studentCode || '',
    name: payload.name || payload.studentName || '',
    lesson: payload.lesson || '',
    activity: payload.activity || '',
    device: payload.device || payload.deviceId || ''
  };

  var resultItems = [];
  if (payload.resultEntry && typeof payload.resultEntry === 'object') {
    resultItems.push(payload.resultEntry);
  }
  if (Array.isArray(payload.results)) {
    for (var r = 0; r < payload.results.length; r++) {
      if (payload.results[r] && typeof payload.results[r] === 'object') {
        resultItems.push(payload.results[r]);
      }
    }
  }

  var examItems = [];
  if (payload.examEntry && typeof payload.examEntry === 'object') {
    examItems.push(payload.examEntry);
  }
  if (Array.isArray(payload.exams)) {
    for (var x = 0; x < payload.exams.length; x++) {
      if (payload.exams[x] && typeof payload.exams[x] === 'object') {
        examItems.push(payload.exams[x]);
      }
    }
  }

  var wrongItems = [];
  var rawWrongs = Array.isArray(payload.wrongEntries)
    ? payload.wrongEntries
    : Array.isArray(payload.wrongLog)
      ? payload.wrongLog
      : [];
  for (var w = 0; w < rawWrongs.length && wrongItems.length < MAX_WRONG_ROWS_PER_REQUEST; w++) {
    if (rawWrongs[w] && typeof rawWrongs[w] === 'object') {
      wrongItems.push(rawWrongs[w]);
    }
  }

  if (resultItems.length === 0 && examItems.length === 0 && wrongItems.length === 0) {
    return counts;
  }

  var tabs = ensureAllAnalyticsSheets(ss);

  if (resultItems.length > 0) {
    var resultRows = [];
    for (var i = 0; i < resultItems.length; i++) {
      resultRows.push(buildResultRow(resultItems[i], meta));
    }
    counts.results = appendRowsBatch(tabs.resultsSheet, resultRows);
  }

  if (examItems.length > 0) {
    var examRows = [];
    for (var j = 0; j < examItems.length; j++) {
      examRows.push(buildExamRow(examItems[j], meta));
    }
    counts.exams = appendRowsBatch(tabs.examsSheet, examRows);
  }

  if (wrongItems.length > 0) {
    var wrongRows = [];
    for (var k = 0; k < wrongItems.length; k++) {
      wrongRows.push(buildWrongRow(wrongItems[k], meta));
    }
    counts.wrongLog = appendRowsBatch(tabs.wrongLogSheet, wrongRows);
  }

  return counts;
}

function readAnalyticsTabObjects(ss, tabName, expectedHeaders) {
  var sheet = ss.getSheetByName(tabName);
  if (!sheet || sheet.getLastRow() <= 1) return [];

  var totalRows = sheet.getLastRow();
  var startRow = 2;
  if (totalRows - 1 > MAX_ANALYTICS_GET_ROWS) {
    startRow = totalRows - MAX_ANALYTICS_GET_ROWS + 1;
  }
  var numRows = totalRows - startRow + 1;
  if (numRows <= 0) return [];

  var headerValues = sheet.getRange(1, 1, 1, expectedHeaders.length).getValues()[0];
  var dataValues = sheet.getRange(startRow, 1, numRows, expectedHeaders.length).getValues();
  var out = [];

  for (var i = 0; i < dataValues.length; i++) {
    var row = dataValues[i];
    if (!row[0] && !row[1] && !row[2]) continue;
    var obj = {};
    for (var c = 0; c < expectedHeaders.length; c++) {
      var key = String(headerValues[c] || expectedHeaders[c]);
      var val = row[c];
      if (val instanceof Date) {
        obj[key] = val.toISOString();
      } else {
        obj[key] = val;
      }
    }
    out.push(obj);
  }
  return out;
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  var lockAcquired = false;
  try {
    lockAcquired = lock.tryLock(10000);
    var rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var data = JSON.parse(rawBody);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var suppliedTeacherKey =
      data.teacherKey || (e && e.parameter && (e.parameter.teacherKey || e.parameter.key)) || '';
    var isTeacher = isTeacherAuthorized_(suppliedTeacherKey);

    // 0) Student Login & Session Verification (no teacherKey required — verifies name/code/status/deviceId)
    if (data.action === 'login') {
      var loginRes = handleStudentLogin_(
        ss,
        data.name || data.studentName || '',
        data.code || data.studentCode || '',
        data.deviceId || data.boundDeviceId || '',
        true
      );
      return jsonOutput_(loginRes);
    }

    if (data.action === 'getStudentSession') {
      var sessionRes = handleStudentLogin_(
        ss,
        data.name || data.studentName || '',
        data.code || data.studentCode || '',
        data.deviceId || data.boundDeviceId || '',
        false
      );
      return jsonOutput_(sessionRes);
    }

    if (data.action === 'getLesson') {
      var lessonRes = handleGetLesson_(
        ss,
        data.name || data.studentName || '',
        data.code || data.studentCode || '',
        data.deviceId || data.boundDeviceId || '',
        data.chapter
      );
      return jsonOutput_(lessonRes);
    }

    if (data.action === 'seedCurriculum') {
      if (!isTeacher) return unauthorizedTeacherResponse_(false);
      return jsonOutput_(handleSeedCurriculum_(ss, data));
    }

    // 1) Save/update global Teacher Broadcast banner (teacherKey required)
    if (data.action === 'setBroadcast') {
      if (!isTeacher) return unauthorizedTeacherResponse_(false);

      var allowedStyles = ['info', 'important', 'promo'];
      var styleVal = String(data.style || 'info');
      if (allowedStyles.indexOf(styleVal) === -1) styleVal = 'info';

      var broadcastObj = {
        id: String(data.id || ('bc_' + new Date().getTime())),
        enabled: Boolean(data.enabled),
        message: String(data.message || '').trim(),
        style: styleVal,
        ctaLabel: String(data.ctaLabel || '').trim(),
        ctaUrl: String(data.ctaUrl || '').trim(),
        updatedAt: String(data.updatedAt || new Date().toISOString())
      };

      PropertiesService.getScriptProperties().setProperty(
        BROADCAST_PROPERTY_KEY,
        JSON.stringify(broadcastObj)
      );

      return jsonOutput_({ ok: true, broadcast: broadcastObj });
    }

    // 1a) Save/update global Portal Settings (teacherKey required)
    if (data.action === 'setPortalSettings') {
      if (!isTeacher) return unauthorizedTeacherResponse_(false);

      var nextSettings = {
        selfRegistrationEnabled: data.selfRegistrationEnabled !== false,
        updatedAt: String(data.updatedAt || new Date().toISOString())
      };
      PropertiesService.getScriptProperties().setProperty(
        PORTAL_SETTINGS_PROPERTY_KEY,
        JSON.stringify(nextSettings)
      );
      return jsonOutput_({ ok: true, portalSettings: nextSettings });
    }

    var sheet = getStudentsSheet(ss);
    ensureStudentsHeaders_(sheet);
    var existingRows = sheet.getDataRange().getValues();

    var defaultAccessObj = {
      chapters: DEFAULT_INITIAL_ALLOWED_CHAPTERS.slice(),
      intlMocks: [],
      arabicMocks: [],
      patterns: []
    };
    var defaultAccessStr = JSON.stringify(defaultAccessObj);

    function findStudentRowNumber(idVal, codeVal) {
      return findStudentRowByIdOrCode_(existingRows, idVal, codeVal);
    }

    // 1b) Dedicated granular analytics logging actions (requires active student code + bound device, or teacherKey)
    if (data.action === 'logResult') {
      var resPayload = {
        ts: data.ts,
        code: data.code || data.studentCode,
        name: data.name || data.studentName,
        lesson: data.lesson,
        activity: data.activity,
        device: data.device || data.deviceId,
        resultEntry: data.resultEntry || data,
        wrongEntries: data.wrongEntries || data.wrongLog || []
      };
      if (!isTeacher) {
        var resCheck = verifyAllSubmissionPairs_(existingRows, resPayload);
        if (!resCheck.ok) return jsonOutput_(resCheck);
      }
      var resCounts = appendGranularAnalytics(ss, resPayload);
      return jsonOutput_({ ok: true, logged: resCounts });
    }

    if (data.action === 'logExam') {
      var examPayload = {
        ts: data.ts,
        code: data.code || data.studentCode,
        name: data.name || data.studentName,
        lesson: data.chapters_scope || data.chaptersScope || data.exam_title || '',
        activity: data.exam_title || data.examTitle || data.exam_type || 'Exam',
        device: data.device || data.deviceId,
        examEntry: data.examEntry || data,
        wrongEntries: data.wrongEntries || data.wrongLog || []
      };
      if (!isTeacher) {
        var examCheck = verifyAllSubmissionPairs_(existingRows, examPayload);
        if (!examCheck.ok) return jsonOutput_(examCheck);
      }
      var examCounts = appendGranularAnalytics(ss, examPayload);
      return jsonOutput_({ ok: true, logged: examCounts });
    }

    if (data.action === 'logWrong' || data.action === 'logWrongBatch') {
      var wrongPayload = {
        ts: data.ts,
        code: data.code || data.studentCode,
        name: data.name || data.studentName,
        lesson: data.lesson,
        activity: data.activity,
        device: data.device || data.deviceId,
        wrongEntries: Array.isArray(data.wrongEntries)
          ? data.wrongEntries
          : Array.isArray(data.wrongLog)
            ? data.wrongLog
            : [data]
      };
      if (!isTeacher) {
        var wrongCheck = verifyActiveStudentSubmission_(
          existingRows,
          wrongPayload.code,
          wrongPayload.device
        );
        if (!wrongCheck.ok) return jsonOutput_(wrongCheck);
      }
      var wrongCounts = appendGranularAnalytics(ss, wrongPayload);
      return jsonOutput_({ ok: true, logged: wrongCounts });
    }

    if (data.action === 'logAnalyticsBatch') {
      if (!isTeacher) {
        var batchCheck = verifyAllSubmissionPairs_(existingRows, data);
        if (!batchCheck.ok) return jsonOutput_(batchCheck);
      }
      var batchCounts = appendGranularAnalytics(ss, data);
      return jsonOutput_({ ok: true, logged: batchCounts });
    }

    // 2) Register a new student (Teacher Dashboard requires teacherKey; Self-Registration requires toggle enabled)
    if (data.action === 'registerStudent') {
      var isSelfRegister = Boolean(data.selfRegister);

      if (!isSelfRegister && !isTeacher) {
        return unauthorizedTeacherResponse_(false);
      }

      if (isSelfRegister) {
        var portalSettings = getPortalSettings_();
        if (!portalSettings.selfRegistrationEnabled) {
          return jsonOutput_({
            ok: false,
            disabled: true,
            error: 'Self-registration is currently disabled by your instructor.'
          });
        }
      }

      var rawName = sanitizeCellText(data.studentName || data.name || '', 80);
      var rawCode = String(data.studentCode || data.code || '').trim().replace(/\s+/g, '');
      var normalizedCode = isSelfRegister ? rawCode.toUpperCase() : rawCode;
      var newStudentId = String(data.studentId || normalizedCode || '').trim();

      if (!rawName || rawName.length < 2) {
        return jsonOutput_({
          ok: false,
          invalid: true,
          error: 'Please enter a valid student name (at least 2 characters).'
        });
      }

      if (!normalizedCode || normalizedCode.length < 4 || normalizedCode.length > 32) {
        return jsonOutput_({
          ok: false,
          invalid: true,
          error: 'Access code must be between 4 and 32 characters.'
        });
      }

      if (isSelfRegister && !/^[A-Z0-9][A-Z0-9_-]{3,31}$/.test(normalizedCode)) {
        return jsonOutput_({
          ok: false,
          invalid: true,
          error:
            'Access code must start with a letter or number and contain only letters, numbers, hyphens, or underscores.'
        });
      }

      if (findStudentRowNumber(newStudentId, normalizedCode) > 0) {
        return jsonOutput_({
          ok: false,
          duplicate: true,
          alreadyExists: true,
          error: 'Code already taken, please choose another.'
        });
      }

      // Self-registrations strictly receive default initial chapters to prevent privilege escalation
      var initialAccessStr = defaultAccessStr;
      if (!isSelfRegister) {
        initialAccessStr =
          typeof data.unlockedAccess === 'string' && data.unlockedAccess.trim()
            ? data.unlockedAccess
            : data.unlockedAccess && typeof data.unlockedAccess === 'object'
              ? JSON.stringify(data.unlockedAccess)
              : defaultAccessStr;
      }

      var initialDevices = parseBoundDeviceIds_(data.deviceId || data.boundDeviceId || '').slice(
        0,
        MAX_BOUND_DEVICES
      );
      var initialBoundStr = serializeBoundDeviceIds_(initialDevices);
      var createdTs = new Date().toISOString();
      var initialStatus = isSelfRegister ? 'Active' : normalizeStudentStatus_(data.status);

      sheet.appendRow([
        sanitizeCellText(newStudentId, 64),
        rawName,
        sanitizeCellText(normalizedCode, 64),
        0,
        0,
        0,
        0,
        0,
        0,
        createdTs,
        '[]',
        '[]',
        '{}',
        initialAccessStr,
        initialBoundStr,
        initialStatus
      ]);

      return jsonOutput_({
        ok: true,
        registered: true,
        student: {
          studentId: newStudentId,
          studentName: rawName,
          studentCode: normalizedCode,
          lastActive: createdTs,
          status: initialStatus,
          unlockedAccess: JSON.parse(initialAccessStr),
          boundDeviceId: initialBoundStr,
          boundDevices: initialDevices
        }
      });
    }

    // 2b) Delete a student record (teacherKey required)
    if (data.action === 'deleteStudent') {
      if (!isTeacher) return unauthorizedTeacherResponse_(false);

      var delRowIndex = findStudentRowNumber(data.studentId, data.studentCode);
      if (delRowIndex > 1) {
        sheet.deleteRow(delRowIndex);
        return jsonOutput_({ ok: true, deleted: true });
      }
      return jsonOutput_({ ok: false, notFound: true });
    }

    // 2c) Ban / Suspend / Reactivate a student account (teacherKey required; Column 14 permissions kept intact)
    if (data.action === 'banStudent' || data.action === 'setStudentStatus') {
      if (!isTeacher) return unauthorizedTeacherResponse_(false);

      var statusRowIndex = findStudentRowNumber(data.studentId, data.studentCode);
      if (statusRowIndex <= 1) {
        return jsonOutput_({ ok: false, notFound: true, error: 'Student not found.' });
      }
      var nextStatus =
        data.action === 'banStudent' && !data.status
          ? 'Banned'
          : normalizeStudentStatus_(data.status || 'Active');
      sheet.getRange(statusRowIndex, 16).setValue(nextStatus);
      return jsonOutput_({ ok: true, status: nextStatus });
    }

    // 3) Update granular access permissions (Column 14 only — teacherKey required)
    if (data.action === 'updateAccess') {
      if (!isTeacher) return unauthorizedTeacherResponse_(false);

      var accessStr =
        typeof data.unlockedAccess === 'string' && data.unlockedAccess.trim()
          ? data.unlockedAccess
          : data.unlockedAccess && typeof data.unlockedAccess === 'object'
            ? JSON.stringify(data.unlockedAccess)
            : defaultAccessStr;

      var accessRowIndex = findStudentRowNumber(data.studentId, data.studentCode);
      if (accessRowIndex > 0) {
        sheet.getRange(accessRowIndex, 14).setValue(accessStr);
        if (data.status !== undefined) {
          sheet.getRange(accessRowIndex, 16).setValue(normalizeStudentStatus_(data.status));
        }
      } else {
        sheet.appendRow([
          String(data.studentId || data.studentCode || ''),
          String(data.studentName || '').trim(),
          String(data.studentCode || '').trim(),
          0,
          0,
          0,
          0,
          0,
          0,
          new Date().toISOString(),
          '[]',
          '[]',
          '{}',
          accessStr,
          '',
          normalizeStudentStatus_(data.status)
        ]);
      }

      return jsonOutput_({ ok: true, updatedAccess: true });
    }

    // 4) Bind student device ID (Column 15 only — allows up to MAX_BOUND_DEVICES = 2 devices per active student)
    if (data.action === 'bindDevice') {
      var incomingDevices = parseBoundDeviceIds_(data.deviceId || data.boundDeviceId || '');
      var bindRowIndex = findStudentRowNumber(data.studentId, data.studentCode);
      if (bindRowIndex > 0 && incomingDevices.length > 0) {
        var bindRow = existingRows[bindRowIndex - 1];
        if (!isTeacher) {
          if (normalizeStudentStatus_(bindRow[15]) !== 'Active') {
            return jsonOutput_({ ok: false, banned: true, error: 'Account is not Active.' });
          }
          var suppliedName = normalizeName_(data.studentName || data.name || '');
          var rowStudentName = normalizeName_(bindRow[1]);
          if (suppliedName && rowStudentName && suppliedName !== rowStudentName) {
            return jsonOutput_({ ok: false, unauthorized: true, error: 'Student identity mismatch.' });
          }
        }
        var currentDevices = parseBoundDeviceIds_(bindRow[14]);
        for (var dIdx = 0; dIdx < incomingDevices.length; dIdx++) {
          var candidate = incomingDevices[dIdx];
          if (currentDevices.indexOf(candidate) !== -1) {
            continue;
          }
          if (currentDevices.length < MAX_BOUND_DEVICES) {
            currentDevices.push(candidate);
          } else {
            return jsonOutput_({
              ok: false,
              alreadyBound: true,
              limitReached: true,
              maxDevices: MAX_BOUND_DEVICES,
              boundDevices: currentDevices,
              boundDeviceId: serializeBoundDeviceIds_(currentDevices)
            });
          }
        }
        var nextBoundStr = serializeBoundDeviceIds_(currentDevices);
        sheet.getRange(bindRowIndex, 15).setValue(nextBoundStr);
        return jsonOutput_({
          ok: true,
          bound: true,
          maxDevices: MAX_BOUND_DEVICES,
          boundDevices: currentDevices,
          boundDeviceId: nextBoundStr
        });
      }
      return jsonOutput_({ ok: false, notFound: true });
    }

    // 5) Unbind student device ID(s) (Column 15 only — teacherKey required)
    if (data.action === 'unbindDevice') {
      if (!isTeacher) return unauthorizedTeacherResponse_(false);

      var unbindRowIndex = findStudentRowNumber(data.studentId, data.studentCode);
      var nextAfterUnbind = '';
      if (unbindRowIndex > 0) {
        var singleDeviceToRemove = String(data.deviceId || '').trim();
        if (singleDeviceToRemove) {
          var existingDevices = parseBoundDeviceIds_(existingRows[unbindRowIndex - 1][14]);
          var remaining = [];
          for (var uIdx = 0; uIdx < existingDevices.length; uIdx++) {
            if (existingDevices[uIdx] !== singleDeviceToRemove) {
              remaining.push(existingDevices[uIdx]);
            }
          }
          nextAfterUnbind = serializeBoundDeviceIds_(remaining);
        }
        sheet.getRange(unbindRowIndex, 15).setValue(nextAfterUnbind);
      }
      return jsonOutput_({
        ok: true,
        unbound: true,
        boundDeviceId: nextAfterUnbind,
        boundDevices: parseBoundDeviceIds_(nextAfterUnbind)
      });
    }

    // 6) Update student progress metrics (Columns 1..13 only; Columns 14..16 preserved intact)
    // Reject any doPost score/exam/progress submission that does not match an active student code + bound device.
    var submissionDevice =
      data.deviceId ||
      data.device ||
      (data.resultEntry && (data.resultEntry.device || data.resultEntry.deviceId)) ||
      (data.examEntry && (data.examEntry.device || data.examEntry.deviceId)) ||
      '';
    var submissionCode = data.studentCode || data.code || '';

    if (!isTeacher) {
      var statsAuthCheck = verifyActiveStudentSubmission_(
        existingRows,
        submissionCode,
        submissionDevice
      );
      if (!statsAuthCheck.ok) {
        return jsonOutput_(statsAuthCheck);
      }
      var allPairsCheck = verifyAllSubmissionPairs_(existingRows, data);
      if (!allPairsCheck.ok) {
        return jsonOutput_(allPairsCheck);
      }
    }

    var targetRowIndex = findStudentRowNumber(data.studentId, data.studentCode);
    if (targetRowIndex <= 1) {
      return jsonOutput_({
        ok: false,
        unauthorized: true,
        error: 'Rejected: student record not found.'
      });
    }

    var breakdownStr =
      typeof data.chaptersBreakdown === 'string'
        ? data.chaptersBreakdown
        : JSON.stringify(data.chaptersBreakdown || []);
    var hskMockStr =
      typeof data.hskMockResults === 'string'
        ? data.hskMockResults
        : JSON.stringify(data.hskMockResults || []);
    var hskPatternStr =
      typeof data.hskPatternStats === 'string'
        ? data.hskPatternStats
        : JSON.stringify(data.hskPatternStats || {});

    var rowValues = [
      String(data.studentId || ''),
      String(data.studentName || ''),
      String(data.studentCode || ''),
      Number(data.totalSolved || 0),
      Number(data.correctCount || 0),
      Number(data.wrongCount || 0),
      Number(data.accuracyPercent || 0),
      Number(data.activeMinutes || 0),
      Number(data.overallProgressPercent || 0),
      data.lastActive || new Date().toISOString(),
      breakdownStr,
      hskMockStr,
      hskPatternStr
    ];

    sheet.getRange(targetRowIndex, 1, 1, rowValues.length).setValues([rowValues]);
    var existingAccessCell = existingRows[targetRowIndex - 1][13];
    if (!existingAccessCell || String(existingAccessCell).trim() === '') {
      sheet.getRange(targetRowIndex, 14).setValue(defaultAccessStr);
    }

    // Also append any optional granular analytics bundled with the progress sync
    var piggybackCounts = appendGranularAnalytics(ss, data);

    return jsonOutput_({ ok: true, logged: piggybackCounts });
  } catch (err) {
    return jsonOutput_({ ok: false, error: String(err) });
  } finally {
    if (lockAcquired) {
      try {
        lock.releaseLock();
      } catch (eRel) {
        // Ignore lock release errors
      }
    }
  }
}

function doGet(e) {
  try {
    var params = e && e.parameter ? e.parameter : {};
    var action = String(params.action || '').trim();

    // Public read: active Teacher Broadcast banner
    if (action === 'getBroadcast') {
      var rawBroadcast = PropertiesService.getScriptProperties().getProperty(BROADCAST_PROPERTY_KEY);
      var parsedBroadcast = null;
      if (rawBroadcast) {
        try {
          parsedBroadcast = JSON.parse(rawBroadcast);
        } catch (errB) {
          parsedBroadcast = null;
        }
      }
      return jsonOutput_({ ok: true, broadcast: parsedBroadcast });
    }

    // Public read: global Portal Settings (self-registration toggle)
    if (action === 'getPortalSettings') {
      return jsonOutput_({ ok: true, portalSettings: getPortalSettings_() });
    }

    // Public boolean-only duplicate code check for self-registration (exposes zero PII)
    if (action === 'checkCodeAvailable') {
      var candidateCode = normalizeCodeCompact_(params.code || params.studentCode || '');
      if (!candidateCode) {
        return jsonOutput_({ ok: false, available: false });
      }
      var ssCheck = SpreadsheetApp.getActiveSpreadsheet();
      var sheetCheck = getStudentsSheet(ssCheck);
      var checkRows = sheetCheck.getDataRange().getValues();
      var taken = findStudentRowByIdOrCode_(checkRows, candidateCode, candidateCode) > 0;
      return jsonOutput_({ ok: true, available: !taken });
    }

    // Student Login verification via GET (verifies name, code, status === 'Active', and bound deviceId)
    if (action === 'login') {
      var ssLogin = SpreadsheetApp.getActiveSpreadsheet();
      return jsonOutput_(
        handleStudentLogin_(
          ssLogin,
          params.name || params.studentName || '',
          params.code || params.studentCode || '',
          params.deviceId || params.boundDeviceId || '',
          true
        )
      );
    }

    // Single-student session & permission check (verifies code, status === 'Active', and bound deviceId)
    if (action === 'getStudentSession') {
      var ssSess = SpreadsheetApp.getActiveSpreadsheet();
      return jsonOutput_(
        handleStudentLogin_(
          ssSess,
          params.name || params.studentName || '',
          params.code || params.studentCode || '',
          params.deviceId || params.boundDeviceId || '',
          false
        )
      );
    }

    // Single-chapter curriculum hydration (verifies name, code, status === 'Active', bound deviceId, and allowedChapters)
    if (action === 'getLesson') {
      var ssLesson = SpreadsheetApp.getActiveSpreadsheet();
      return jsonOutput_(
        handleGetLesson_(
          ssLesson,
          params.name || params.studentName || '',
          params.code || params.studentCode || '',
          params.deviceId || params.boundDeviceId || '',
          params.chapter
        )
      );
    }

    // Require TEACHER_KEY for verifying teacher login and all full-read Teacher Dashboard requests
    var suppliedKey = params.teacherKey || params.key || '';
    if (!isTeacherAuthorized_(suppliedKey)) {
      return unauthorizedTeacherResponse_(true);
    }

    if (action === 'verifyTeacher') {
      return jsonOutput_({ ok: true, authorized: true });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();

    // Auto-create missing analytics tabs cleanly on first GET as well
    try {
      ensureAllAnalyticsSheets(ss);
    } catch (eInit) {
      // Proceed safely even if running in a restricted read context
    }

    var sheet = getStudentsSheet(ss);
    var values = sheet.getDataRange().getValues();
    var students = [];

    if (values.length > 1) {
      var headers = values[0];

      for (var i = 1; i < values.length; i++) {
        var row = values[i];
        if (!row[0] && !row[1] && !row[2]) continue;

        var item = {};
        for (var c = 0; c < headers.length; c++) {
          item[String(headers[c])] = row[c];
        }

        var rawBreakdown = item.chaptersBreakdown !== undefined ? item.chaptersBreakdown : row[10];
        var parsedBreakdown = [];
        if (typeof rawBreakdown === 'string' && rawBreakdown.trim()) {
          try { parsedBreakdown = JSON.parse(rawBreakdown); } catch (e0) { parsedBreakdown = []; }
        } else if (Array.isArray(rawBreakdown)) {
          parsedBreakdown = rawBreakdown;
        }

        var rawHskMock = item.hskMockResults !== undefined ? item.hskMockResults : row[11];
        var parsedHskMock = [];
        if (typeof rawHskMock === 'string' && rawHskMock.trim()) {
          try { parsedHskMock = JSON.parse(rawHskMock); } catch (e1) { parsedHskMock = []; }
        } else if (Array.isArray(rawHskMock)) {
          parsedHskMock = rawHskMock;
        }

        var rawHskPattern = item.hskPatternStats !== undefined ? item.hskPatternStats : row[12];
        var parsedHskPattern = {};
        if (typeof rawHskPattern === 'string' && rawHskPattern.trim()) {
          try { parsedHskPattern = JSON.parse(rawHskPattern); } catch (e2) { parsedHskPattern = {}; }
        } else if (rawHskPattern && typeof rawHskPattern === 'object') {
          parsedHskPattern = rawHskPattern;
        }

        var rawAccess = item.unlockedAccess !== undefined ? item.unlockedAccess : row[13];
        var parsedAccess = { chapters: [1], intlMocks: [], arabicMocks: [], patterns: [] };
        if (typeof rawAccess === 'string' && rawAccess.trim()) {
          try { parsedAccess = JSON.parse(rawAccess); } catch (e3) { parsedAccess = { chapters: [1], intlMocks: [], arabicMocks: [], patterns: [] }; }
        } else if (rawAccess && typeof rawAccess === 'object') {
          parsedAccess = rawAccess;
        }

        var rawBoundDevice = item.boundDeviceId !== undefined ? item.boundDeviceId : row[14];
        var parsedBoundDevices = parseBoundDeviceIds_(rawBoundDevice);
        var parsedBoundDevice = serializeBoundDeviceIds_(parsedBoundDevices);
        var rawStatus = item.status !== undefined ? item.status : row[15];
        var normalizedStatus = normalizeStudentStatus_(rawStatus);

        students.push({
          studentId: String(item.studentId || row[0] || ''),
          studentName: String(item.studentName || row[1] || ''),
          studentCode: String(item.studentCode || row[2] || ''),
          totalSolved: Number(item.totalSolved || row[3] || 0),
          correctCount: Number(item.correctCount || row[4] || 0),
          wrongCount: Number(item.wrongCount || row[5] || 0),
          accuracyPercent: Number(item.accuracyPercent || row[6] || 0),
          activeMinutes: Number(item.activeMinutes || row[7] || 0),
          overallProgressPercent: Number(item.overallProgressPercent || row[8] || 0),
          lastActive: item.lastActive ? String(item.lastActive) : '',
          chaptersBreakdown: parsedBreakdown,
          hskMockResults: parsedHskMock,
          hskPatternStats: parsedHskPattern,
          unlockedAccess: parsedAccess,
          boundDeviceId: parsedBoundDevice,
          boundDevices: parsedBoundDevices,
          status: normalizedStatus
        });
      }
    }

    var results = readAnalyticsTabObjects(ss, TAB_RESULTS, RESULTS_HEADERS);
    var exams = readAnalyticsTabObjects(ss, TAB_EXAMS, EXAMS_HEADERS);
    var wrongLog = readAnalyticsTabObjects(ss, TAB_WRONG_LOG, WRONG_LOG_HEADERS);

    // Return backward-compatible envelope (`students` array read by existing dashboard,
    // plus granular `results`, `exams`, `wrongLog`, `portalSettings`, and `curriculumStatus`).
    return jsonOutput_({
      ok: true,
      students: students,
      results: results,
      exams: exams,
      wrongLog: wrongLog,
      portalSettings: getPortalSettings_(),
      curriculumStatus: getCurriculumStatus_(ss)
    });
  } catch (err) {
    return jsonOutput_({
      ok: false,
      students: [],
      results: [],
      exams: [],
      wrongLog: [],
      error: String(err)
    });
  }
}
