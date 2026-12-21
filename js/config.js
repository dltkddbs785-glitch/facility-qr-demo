/**
 * 설비 QR 점검 사이트 설정
 *
 * [데모 모드]  API_URL 이 빈 문자열이면 브라우저 localStorage 에 저장합니다.
 * [서버 모드]  Google Apps Script 웹앱을 배포한 뒤 실행 URL(.../exec)을
 *              API_URL 에 넣기만 하면 같은 화면 그대로 서버(구글 스프레드시트) 저장으로 전환됩니다.
 *              (샘플 서버 스크립트: apps-script/Code.gs)
 */
window.FACILITY_CONFIG = {
  SITE_TITLE: '설비 점검',
  SITE_VERSION: '2026.12.21',

  // 예: 'https://script.google.com/macros/s/AKfycbxxxxxxxx/exec'
  API_URL: '',

  // localStorage 키 (데모 모드)
  STORAGE_KEY: 'facility-qr-demo:records:v2',
  SEED_KEY: 'facility-qr-demo:seeded:v2',
  INSPECTOR_KEY: 'facility-qr-demo:lastInspector',
};
