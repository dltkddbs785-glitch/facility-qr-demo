/**
 * 설비 정의 및 초기 샘플 데이터
 *
 * - 분야(category) : 기계 / 전기 / 소방 / 시설
 * - 점검 결과(result) : normal(정상) / replace(교체) / repair(보수) / caution(주의)
 * - 구분(gubun)     : 선택 안 함 / 소음 / 누수 / 누유 / 온도이상 / 작동불량 / 노후화 / 기타
 * - metrics         : 선택 입력 수치 체크 (기준 범위를 벗어나면 입력칸에 경고 표시)
 *
 * 기존 QR 3종(TR-01, PUMP-01, AHU-01)의 설비코드는 QR 이미지와 100% 호환되도록 그대로 유지합니다.
 */
window.FACILITY_RESULTS = {
  normal: { key: 'normal', label: '정상' },
  replace: { key: 'replace', label: '교체' },
  repair: { key: 'repair', label: '보수' },
  caution: { key: 'caution', label: '주의' },
};
window.FACILITY_RESULT_ORDER = ['normal', 'replace', 'repair', 'caution'];
window.FACILITY_RESULT_LABELS = { normal: '정상', replace: '교체', repair: '보수', caution: '주의' };
window.FACILITY_CATEGORIES = ['기계', '전기', '소방', '시설'];
window.FACILITY_GUBUNS = ['', '소음', '누수', '누유', '온도이상', '작동불량', '노후화', '기타'];

window.FACILITY_EQUIPMENTS = [
  {
    id: 'AHU-01',
    name: '공조기 1호기',
    category: '기계',
    type: '공조기',
    location: '옥상 기계실',
    installYear: 2009,
    metrics: [
      {
        key: 'motorTemp', label: '급기 모터 온도', unit: '℃', step: '0.1',
        placeholder: '예: 52.4', criterion: '정상 기준 70℃ 이하', normalRange: { max: 70 },
      },
    ],
  },
  {
    id: 'FAN-01',
    name: '배기팬 1호기',
    category: '기계',
    type: '배기팬',
    location: '옥상 기계실',
    installYear: 2014,
    metrics: [
      {
        key: 'motorTemp', label: '모터 온도', unit: '℃', step: '0.1',
        placeholder: '예: 48.0', criterion: '정상 기준 75℃ 이하', normalRange: { max: 75 },
      },
    ],
  },
  {
    id: 'TR-01',
    name: '변압기 1호기',
    category: '전기',
    type: '변압기',
    location: '지하 1층 전기실',
    installYear: 2018,
    metrics: [
      {
        key: 'temp', label: '권선/외함 온도', unit: '℃', step: '0.1',
        placeholder: '예: 48.5', criterion: '정상 기준 80℃ 이하', normalRange: { max: 80 },
      },
    ],
  },
  {
    id: 'SW-01',
    name: '수배전반 1호기',
    category: '전기',
    type: '수배전반',
    location: '지하 1층 전기실',
    installYear: 2019,
    metrics: [
      {
        key: 'busbarTemp', label: '부스바 온도', unit: '℃', step: '0.1',
        placeholder: '예: 41.2', criterion: '정상 기준 70℃ 이하', normalRange: { max: 70 },
      },
    ],
  },
  {
    id: 'PUMP-01',
    name: '주 소방펌프',
    category: '소방',
    type: '소방펌프',
    location: '지하 2층 펌프실',
    installYear: 2016,
    metrics: [
      {
        key: 'pressure', label: '토출 압력', unit: 'MPa', step: '0.01',
        placeholder: '예: 0.72', criterion: '정상 기준 0.50 ~ 0.90 MPa', normalRange: { min: 0.5, max: 0.9 },
      },
    ],
  },
];

(function () {
  'use strict';

  function isValidNumberValue(v) {
    if (typeof v === 'number') return isFinite(v);
    const s = String(v === undefined || v === null ? '' : v).trim().replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(s) && isFinite(Number(s));
  }

  function rangeText(metric) {
    const r = metric.normalRange || {};
    if (r.min != null && r.max != null) return `${r.min} ~ ${r.max}${metric.unit || ''}`;
    if (r.max != null) return `${r.max}${metric.unit || ''} 이하`;
    if (r.min != null) return `${r.min}${metric.unit || ''} 이상`;
    return '';
  }

  function isMetricAbnormal(metric, value) {
    if (!metric.normalRange || !isValidNumberValue(value)) return false;
    const n = Number(String(value).trim().replace(',', '.'));
    const r = metric.normalRange;
    if (r.min != null && n < r.min) return true;
    if (r.max != null && n > r.max) return true;
    return false;
  }

  function metricValueText(metric, value) {
    const n = Number(String(value).trim().replace(',', '.'));
    const num = isFinite(n) ? String(n) : String(value);
    return `${num}${metric.unit || ''}`;
  }

  window.isValidNumberValue = isValidNumberValue;
  window.isMetricAbnormal = isMetricAbnormal;
  window.facilityMetricValueText = metricValueText;
  window.facilityRangeText = rangeText;

  function pad2(n) { return String(n).padStart(2, '0'); }
  function dateStr(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }

  /**
   * 초기 데모 데이터
   *  - AHU-01 : 오늘 점검 완료 (정상)
   *  - TR-01  : 어제 주의 판정 (온도이상) + 35일 전 정상 이력
   *  - PUMP-01: 3일 전 보수
   *  - FAN-01 : 6일 전 교체
   *  - SW-01  : 2일 전 정상
   * 네 가지 결과 색상(정상·교체·보수·주의)이 모두 보이도록 구성했습니다.
   */
  window.buildFacilitySeedRecords = function () {
    const now = new Date();
    const byId = {};
    window.FACILITY_EQUIPMENTS.forEach(e => { byId[e.id] = e; });

    function at(daysAgo, h, m) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
      d.setDate(d.getDate() - daysAgo);
      return d;
    }
    // 오늘 점검 기록은 현재 시각보다 조금 Earlier 시각으로 (자정 직후에도 날짜가 오늘로 유지)
    function earlierToday(minutesAgo) {
      let t = new Date(now.getTime() - minutesAgo * 60000);
      if (dateStr(t) !== dateStr(now)) t = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 5, 0, 0);
      return t;
    }
    function make(equipId, when, inspector, result, gubun, content, notes, metrics) {
      const eq = byId[equipId];
      return {
        id: 'seed_' + equipId + '_' + when.getTime(),
        equipmentId: eq.id,
        equipmentName: eq.name,
        category: eq.category,
        location: eq.location,
        inspectedDate: dateStr(when),
        inspectedAt: when.toISOString(),
        inspector,
        gubun: gubun || '',
        content: content || '',
        notes: notes || '',
        result,
        metrics: metrics || {},
        photos: [],
      };
    }

    return [
      make('AHU-01', earlierToday(80), '김설비', 'normal', '',
        '외관 및 필터 청결 상태 양호. 벨트 장력 정상, 드레인 배수 원활.', '', { motorTemp: 52.4 }),
      make('TR-01', at(1, 14, 20), '김설비', 'caution', '온도이상',
        '외함 온도 82℃로 정상 기준(80℃) 초과. 냉각팬 작동 상태 확인 및 주간 재측정 필요.',
        '부하 분산 후 재측정 예정', { temp: 82.0 }),
      make('SW-01', at(2, 10, 5), '박전기', 'normal', '',
        '계기·표시등 상태 정상. 부스바 접합부 과열 흔적 없음.', '', { busbarTemp: 41.2 }),
      make('PUMP-01', at(3, 16, 40), '이점검', 'repair', '누수',
        '패킹부 미세 누수 확인. 패킹 너트 조임 및 보수 완료.', '1주 후 재점검', { pressure: 0.58 }),
      make('FAN-01', at(6, 11, 15), '이점검', 'replace', '노후화',
        '베어링 마모 및 소음 발생으로 모터 어셈블리 교체 실시.', '', { motorTemp: 63.5 }),
      make('TR-01', at(35, 9, 30), '김설비', 'normal', '',
        '정기 점검 실시. 외관·접지 상태 양호.', '', { temp: 47.8 }),
    ];
  };
})();
