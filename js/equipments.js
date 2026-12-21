/**
 * 샘플 설비 3종 및 점검 항목 정의
 * - items[].type = 'check'    : 정상 / 이상 큰 버튼 선택
 * - items[].type = 'number'   : 수치 입력 (normalRange 범위를 벗어나면 자동 '이상' 판정)
 */
window.FACILITY_EQUIPMENTS = [
  {
    id: 'TR-01',
    name: '변압기 1호기',
    shortName: '변압기',
    location: '지하 1층 전기실',
    icon: '⚡',
    tint: '#fef3c7',
    items: [
      { key: 'appearance', label: '외관·누유 상태', type: 'check', hint: '누유·부식·손상 여부 확인' },
      {
        key: 'temp', label: '권선/외함 온도', type: 'number', unit: '℃', step: '0.1',
        placeholder: '예: 48.5', criterion: '정상 기준 80℃ 이하', normalRange: { min: 0, max: 80 },
        hint: '초과 시 이상 판정',
      },
      { key: 'noise', label: '이상음·진동 여부', type: 'check', hint: '웅웅거리는 소리·떨림 확인' },
      { key: 'grounding', label: '접지·단자 과열 여부', type: 'check', hint: '변색·발열·접지선 체결 확인' },
    ],
  },
  {
    id: 'PUMP-01',
    name: '주 소방펌프',
    shortName: '소방펌프',
    location: '지하 2층 펌프실',
    icon: '💧',
    tint: '#fee2e2',
    items: [
      {
        key: 'pressure', label: '토출 압력', type: 'number', unit: 'MPa', step: '0.01',
        placeholder: '예: 0.72', criterion: '정상 기준 0.50 ~ 0.90 MPa', normalRange: { min: 0.5, max: 0.9 },
        hint: '범위 이탈 시 이상 판정',
      },
      { key: 'leak', label: '패킹/배관 누수 여부', type: 'check', hint: '패킹부·플랜지·배관 누수 확인' },
      { key: 'autoMode', label: '제어반 자동(AUTO) 위치', type: 'check', hint: '정상 = AUTO 유지 / 이상 = 수동 전환 등' },
      { key: 'noise', label: '이상음·진동 여부', type: 'check', hint: '공회전음·캐비테이션음·떨림 확인' },
    ],
  },
  {
    id: 'AHU-01',
    name: '공조기 1호기',
    shortName: '공조기',
    location: '옥상 기계실',
    icon: '❄️',
    tint: '#dbeafe',
    items: [
      { key: 'airflow', label: '급·배기 풍량 및 댐퍼 작동', type: 'check', hint: '풍량 이상·댐퍼 고착 여부' },
      { key: 'filter', label: '필터 청결 상태', type: 'check', hint: '먼지 퇴적·손상·교체 시기' },
      { key: 'belt', label: '벨트 마모·진동 여부', type: 'check', hint: '벨트 장력·균열·풀리 떨림' },
      { key: 'drain', label: '배수 드레인 상태', type: 'check', hint: '드레인 팬 고임·배수관 막힘' },
    ],
  },
];

(function () {
  function isValidNumberValue(v) {
    if (typeof v === 'number') return isFinite(v);
    const s = String(v === undefined || v === null ? '' : v).trim().replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(s) && isFinite(Number(s));
  }

  function rangeText(item) {
    const r = item.normalRange || {};
    if (r.min != null && r.max != null) return `${r.min} ~ ${r.max}${item.unit || ''}`;
    if (r.max != null) return `${r.max}${item.unit || ''} 이하`;
    if (r.min != null) return `${r.min}${item.unit || ''} 이상`;
    return '';
  }

  function isNumberAbnormalItem(item, value) {
    if (!item.normalRange || !isValidNumberValue(value)) return false;
    const n = Number(String(value).trim().replace(',', '.'));
    const r = item.normalRange;
    if (r.min != null && n < r.min) return true;
    if (r.max != null && n > r.max) return true;
    return false;
  }

  function itemValueText(item, value) {
    if (item.type === 'check') return value === 'abnormal' ? '이상' : '정상';
    const n = Number(String(value).trim().replace(',', '.'));
    const num = isFinite(n) ? String(n) : String(value);
    return `${num}${item.unit || ''}`;
  }

  /** 입력값 맵을 받아 이상 항목 목록을 계산한다 */
  function evaluateFacilityRecord(equip, values) {
    const abnormal = [];
    if (!equip) return abnormal;
    for (const item of equip.items) {
      const v = values ? values[item.key] : undefined;
      if (item.type === 'check') {
        if (v === 'abnormal') abnormal.push({ key: item.key, label: item.label, text: '이상' });
      } else if (isNumberAbnormalItem(item, v)) {
        const range = rangeText(item);
        abnormal.push({
          key: item.key,
          label: item.label,
          text: itemValueText(item, v) + (range ? ` (기준 ${range})` : ''),
        });
      }
    }
    return abnormal;
  }

  window.isValidNumberValue = isValidNumberValue;
  window.isNumberAbnormalItem = isNumberAbnormalItem;
  window.facilityItemValueText = itemValueText;
  window.facilityRangeText = rangeText;
  window.evaluateFacilityRecord = evaluateFacilityRecord;

  /**
   * 초기 데모 데이터 (최초 1회 자동 생성)
   * 오늘 날짜 기준 '완료/미점검'이 구분되도록:
   *  - TR-01 : 오늘 조금 전 점검 완료(정상)
   *  - PUMP-01 : 어제 점검(이상 판정) → 오늘 미점검 + 이상 발생 1대로 표시
   *  - AHU-01 : 점검 이력 없음 → 오늘 미점검
   */
  window.buildFacilitySeedRecords = function () {
    const now = new Date();
    const byCode = {};
    window.FACILITY_EQUIPMENTS.forEach(e => { byCode[e.id] = e; });

    function earlierToday(minutesAgo) {
      let t = new Date(now.getTime() - minutesAgo * 60000);
      if (t.getDate() !== now.getDate() || t.getMonth() !== now.getMonth() || t.getFullYear() !== now.getFullYear()) {
        t = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 5, 0, 0);
      }
      return t.toISOString();
    }
    function yesterdayAt(h, m) {
      const d = new Date(now);
      d.setDate(d.getDate() - 1);
      d.setHours(h, m, 0, 0);
      return d.toISOString();
    }
    function make(equipId, inspectedAt, inspector, items, notes) {
      const eq = byCode[equipId];
      const abnormalItems = evaluateFacilityRecord(eq, items);
      return {
        id: 'seed_' + equipId + '_' + new Date(inspectedAt).getTime(),
        equipmentId: eq.id,
        equipmentName: eq.name,
        location: eq.location,
        inspectedAt,
        inspector,
        items,
        abnormalItems,
        result: abnormalItems.length ? 'abnormal' : 'normal',
        notes,
      };
    }

    return [
      make('TR-01', earlierToday(95), '김설비',
        { appearance: 'normal', temp: 48.6, noise: 'normal', grounding: 'normal' },
        '이상 없음. 외함 온도 안정적.'),
      make('PUMP-01', yesterdayAt(16, 40), '이점검',
        { pressure: 0.58, leak: 'abnormal', autoMode: 'normal', noise: 'normal' },
        '패킹부 미세 누수 확인 — 정비 요청함.'),
    ];
  };
})();
