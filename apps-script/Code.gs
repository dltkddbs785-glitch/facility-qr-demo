/**
 * 설비 QR 점검 — 서버 저장용 Google Apps Script 웹앱 템플릿 (참고용)
 *
 * 사용 순서
 *  1. Google 스프레드시트를 새로 만들고, 시트 이름을 '점검기록'으로 지정(또는 아래 SHEET_NAME 수정)
 *  2. 확장 프로그램 → Apps Script → 아래 코드를 붙여넣고 저장
 *  3. 배포 → 새 배포 → 유형 '웹 앱'
 *     - 실행 대상: 나
 *     - 액세스 권한: 모든 사용자 (Anyone)
 *  4. 배포 후 나오는 웹 앱 URL(.../exec)을 복사해 사이트의 js/config.js 에 붙여넣기
 *       window.FACILITY_CONFIG = { API_URL: 'https://script.google.com/macros/s/.../exec', ... }
 *  5. 사이트를 다시 열면 상단 칩이 '서버 저장'으로 바뀌고, 모든 제출이 시트에 누적됩니다.
 *
 * API 규약 (사이트 js/storage.js 의 AppsScriptStore 와 동일)
 *   GET  <url>?action=list  -> { ok: true, records: [ ...점검 기록... ] }
 *   POST <url>  body: { action: 'add', record: { ... } }
 *                           -> { ok: true, record: { ... } }
 *
 * ※ 이 파일은 예시 템플릿이며, 실제 배포·검증은 아직 하지 않았습니다.
 */

var SHEET_NAME = '점검기록';
var HEADERS = ['id', 'inspectedAt', 'equipmentId', 'equipmentName', 'location', 'result', 'inspector', 'items', 'abnormalItems', 'notes'];

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || 'list';
  if (action === 'list') {
    return json_({ ok: true, records: readRecords_() });
  }
  return json_({ ok: false, error: 'unknown action: ' + action });
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    if (body.action === 'add' && body.record) {
      var sheet = getSheet_();
      var record = body.record;
      var row = HEADERS.map(function (h) {
        var v = record[h];
        if (v !== null && typeof v === 'object') return JSON.stringify(v);
        return v === undefined || v === null ? '' : v;
      });
      sheet.appendRow(row);
      return json_({ ok: true, record: record });
    }
    return json_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
  return sheet;
}

function readRecords_() {
  var sheet = getSheet_();
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  return values.filter(function (row) { return row[0] || row[1]; }).map(function (row) {
    var rec = {};
    HEADERS.forEach(function (h, i) { rec[h] = row[i]; });
    rec.items = parseJson_(rec.items, {});
    rec.abnormalItems = parseJson_(rec.abnormalItems, []);
    if (rec.inspectedAt instanceof Date) rec.inspectedAt = rec.inspectedAt.toISOString();
    return rec;
  });
}

function parseJson_(v, fallback) {
  if (v !== null && typeof v === 'object') return v;
  try { return JSON.parse(v); } catch (err) { return fallback; }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
