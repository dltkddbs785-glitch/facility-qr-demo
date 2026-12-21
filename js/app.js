/**
 * 설비 QR 점검 앱 (순수 JS)
 *  - ?id=<설비코드>       : 해당 설비 점검 입력 화면
 *  - ?mode=dashboard      : 전체 설비 현황 대시보드 (파라미터 없이 루트로 들어와도 대시보드)
 */
(function () {
  'use strict';

  const CFG = window.FACILITY_CONFIG || {};
  const EQUIPMENTS = window.FACILITY_EQUIPMENTS || [];
  const store = window.createFacilityStore();
  const IS_SERVER = window.FACILITY_STORE_MODE === 'server';
  const INSPECTOR_KEY = CFG.INSPECTOR_KEY || 'facility-qr-demo:lastInspector';

  let records = [];
  let flash = null; // 제출 직후 상단 안내 배너

  const els = {
    title: document.getElementById('appTitle'),
    sub: document.getElementById('appSub'),
    modeChip: document.getElementById('modeChip'),
    tabs: document.getElementById('tabNav'),
    main: document.getElementById('main'),
    toast: document.getElementById('toast'),
  };

  /* ------------------------------ 유틸 ------------------------------ */
  const pad2 = n => String(n).padStart(2, '0');
  const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

  function escapeHtml(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c]);
  }

  function fmtDateTime(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function fmtDateKo(d) {
    return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`;
  }

  function isToday(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return false;
    const now = new Date();
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  }

  function sortDesc(list) {
    return [...list].sort((a, b) => new Date(b.inspectedAt).getTime() - new Date(a.inspectedAt).getTime());
  }

  function eqById(id) {
    return EQUIPMENTS.find(e => e.id === id) || null;
  }

  function toast(msg) {
    if (!els.toast) return;
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => els.toast.classList.remove('show'), 2800);
  }

  function getLastInspector() {
    try { return window.safeFacilityStorage ? window.safeFacilityStorage.get(INSPECTOR_KEY) || '' : ''; } catch (e) { return ''; }
  }
  function saveLastInspector(name) {
    try { if (window.safeFacilityStorage) window.safeFacilityStorage.set(INSPECTOR_KEY, name); } catch (e) { /* ignore */ }
  }

  /* ---------------------------- 상태 계산 ---------------------------- */
  function statusOf(equip) {
    const latest = sortDesc(records.filter(r => r.equipmentId === equip.id))[0] || null;
    const doneToday = latest ? isToday(latest.inspectedAt) : false;
    let badge;
    if (!latest) badge = { text: '미점검', cls: 'badge-pending' };
    else if (doneToday) badge = latest.result === 'abnormal'
      ? { text: '이상', cls: 'badge-abnormal' }
      : { text: '정상', cls: 'badge-normal' };
    else badge = { text: '미점검', cls: 'badge-pending' };
    return { latest, doneToday, badge, latestAbnormal: !!(latest && latest.result === 'abnormal') };
  }

  function resultBadge(result) {
    return result === 'abnormal'
      ? '<span class="badge badge-abnormal">⚠ 이상</span>'
      : '<span class="badge badge-normal">✓ 정상</span>';
  }

  function recordDetailHtml(r) {
    const eq = eqById(r.equipmentId);
    if (!eq || !r.items) return '';
    return eq.items.map(it => {
      const v = r.items[it.key];
      if (v === undefined) return '';
      const ab = it.type === 'check' ? v === 'abnormal' : window.isNumberAbnormalItem(it, v);
      return `<span class="det${ab ? ' det-abn' : ''}">${escapeHtml(it.label)} <b>${escapeHtml(window.facilityItemValueText(it, v))}</b></span>`;
    }).join('');
  }

  /* ------------------------- 공통 크롬(상단 바·탭) ------------------------- */
  function renderChrome(activeKey, title, sub) {
    els.title.textContent = title;
    els.sub.textContent = sub || '';
    const siteTitle = CFG.SITE_TITLE || '설비 점검 관리';
    document.title = (title && title !== siteTitle ? title + ' · ' : '') + siteTitle;
    els.modeChip.textContent = IS_SERVER ? '서버 저장' : '데모 저장';
    els.modeChip.classList.toggle('server', IS_SERVER);
    els.modeChip.title = IS_SERVER
      ? 'Google Apps Script 웹앱에 저장 중'
      : '이 브라우저(localStorage)에만 저장 (데모)';

    const tabs = [
      { key: 'dashboard', href: '?mode=dashboard', label: '📊 전체 현황' },
      ...EQUIPMENTS.map(e => ({ key: e.id, href: '?id=' + encodeURIComponent(e.id), label: e.icon + ' ' + e.shortName })),
    ];
    els.tabs.innerHTML = tabs.map(t =>
      `<a class="tab${t.key === activeKey ? ' active' : ''}" href="${t.href}"${t.key === activeKey ? ' aria-current="page"' : ''}>${escapeHtml(t.label)}</a>`
    ).join('');
  }

  /* ----------------------------- 대시보드 ----------------------------- */
  function renderDashboard() {
    const now = new Date();
    renderChrome('dashboard', CFG.SITE_TITLE || '설비 점검 관리', fmtDateKo(now) + ' 기준');

    const stats = EQUIPMENTS.map(e => ({ eq: e, st: statusOf(e) }));
    const doneCount = stats.filter(s => s.st.doneToday).length;
    const pendingCount = EQUIPMENTS.length - doneCount;
    const abnormalCount = stats.filter(s => s.st.latestAbnormal).length;
    const abnormalNames = stats.filter(s => s.st.latestAbnormal).map(s => s.eq.name).join(', ');

    const cardsHtml = stats.map(({ eq, st }) => {
      const { latest, doneToday, badge, latestAbnormal } = st;
      let extra = '';
      if (!latest) {
        extra = '<div class="eq-empty">점검 이력이 없습니다 — 탭하여 첫 점검을 입력하세요</div>';
      } else if (!doneToday && latestAbnormal) {
        extra = '<div class="eq-alert">⚠ 최근 점검 이상 판정 — 오늘 재점검 필요</div>';
      } else if (!doneToday) {
        extra = '<div class="eq-empty">최근 판정 정상 · 오늘 재점검 전</div>';
      } else if (latest.notes) {
        extra = `<div class="eq-note">비고: ${escapeHtml(latest.notes)}</div>`;
      }
      return `
      <a class="eq-card" href="?id=${encodeURIComponent(eq.id)}" aria-label="${escapeHtml(eq.name)} 점검 화면으로 이동">
        <div class="eq-card-head">
          <div class="eq-icon" style="background:${eq.tint}">${eq.icon}</div>
          <div class="eq-title-wrap">
            <div class="eq-name">${escapeHtml(eq.name)} <span class="eq-code">${escapeHtml(eq.id)}</span></div>
            <div class="eq-loc">${escapeHtml(eq.location)}</div>
          </div>
          <span class="badge ${badge.cls}">${badge.text}</span>
        </div>
        <div class="eq-meta">
          <div><span class="meta-k">최근 점검일시</span><span class="meta-v">${latest ? fmtDateTime(latest.inspectedAt) : '—'}</span></div>
          <div><span class="meta-k">점검자</span><span class="meta-v">${latest ? escapeHtml(latest.inspector || '—') : '—'}</span></div>
        </div>
        ${extra}
        <span class="eq-arrow" aria-hidden="true">›</span>
      </a>`;
    }).join('');

    const allSorted = sortDesc(records);
    const historyHtml = allSorted.length
      ? allSorted.map(r => {
          const eq = eqById(r.equipmentId);
          const name = r.equipmentName || (eq ? eq.name : r.equipmentId);
          const abn = Array.isArray(r.abnormalItems) && r.abnormalItems.length
            ? `<div class="hist-abn">이상 항목: ${r.abnormalItems.map(a => escapeHtml(a.label + ' (' + a.text + ')')).join(', ')}</div>`
            : '';
          const notes = r.notes ? `<div class="hist-notes">비고: ${escapeHtml(r.notes)}</div>` : '';
          return `
          <li class="hist-item">
            <div class="hist-top">
              ${resultBadge(r.result)}
              <span class="hist-eq">${escapeHtml(name)} <span class="hist-code">${escapeHtml(r.equipmentId)}</span></span>
              <time class="hist-time" datetime="${escapeHtml(r.inspectedAt)}">${fmtDateTime(r.inspectedAt)}</time>
            </div>
            <div class="hist-detail">${recordDetailHtml(r)}</div>
            ${abn}${notes}
            <div class="hist-by">점검자 ${escapeHtml(r.inspector || '—')}</div>
          </li>`;
        }).join('')
      : '<li class="empty-li">아직 점검 이력이 없습니다.</li>';

    const resetBtnHtml = IS_SERVER ? '' : '<button type="button" class="btn btn-outline danger" id="resetBtn">↺ 데모 초기화</button>';
    const footnote = IS_SERVER
      ? '서버 저장 모드 — Google Apps Script 웹앱에 기록을 저장하고 있습니다.'
      : '데모 모드 — 점검 기록은 이 브라우저(localStorage)에만 저장됩니다. <code>js/config.js</code>의 <code>API_URL</code>에 Google Apps Script 웹앱 주소를 넣으면 서버 저장으로 전환됩니다.';

    els.main.innerHTML = `
      <section class="summary" aria-label="오늘 점검 요약">
        <div class="stat done"><div class="stat-num">${doneCount}</div><div class="stat-label">오늘 점검 완료</div><div class="stat-sub">전체 ${EQUIPMENTS.length}대 중</div></div>
        <div class="stat pending"><div class="stat-num">${pendingCount}</div><div class="stat-label">미점검</div><div class="stat-sub">오늘 아직 점검 전</div></div>
        <div class="stat abnormal"><div class="stat-num">${abnormalCount}</div><div class="stat-label">이상 발생</div><div class="stat-sub">${abnormalCount ? escapeHtml(abnormalNames) + ' · 최근 판정' : '최근 판정 기준'}</div></div>
      </section>

      <section aria-label="설비별 현황">
        <div class="section-title"><h2>설비별 현황</h2><span class="section-sub">탭하여 점검 입력</span></div>
        ${cardsHtml}
      </section>

      <section class="card" aria-label="최근 점검 이력">
        <div class="card-head"><h3>최근 점검 이력</h3><span class="count-chip">${allSorted.length}건</span></div>
        <ul class="hist-list">${historyHtml}</ul>
      </section>

      <div class="actions">
        <button type="button" class="btn btn-outline" id="csvBtn">⬇ CSV 다운로드</button>
        ${resetBtnHtml}
      </div>
      <p class="footnote">${footnote}</p>
    `;

    document.getElementById('csvBtn').addEventListener('click', downloadCsv);
    const resetBtn = document.getElementById('resetBtn');
    if (resetBtn) resetBtn.addEventListener('click', onReset);
  }

  function csvCell(value) {
    let s = value === undefined || value === null ? '' : String(value);
    // 엑셀 수식 인젝션 방지
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function downloadCsv() {
    const sorted = sortDesc(records);
    const header = ['점검일시', '설비코드', '설비명', '설치위치', '판정', '점검자', '점검항목 상세', '이상 항목', '특이사항'];
    const rows = sorted.map(r => {
      const eq = eqById(r.equipmentId);
      const name = r.equipmentName || (eq ? eq.name : r.equipmentId);
      const loc = r.location || (eq ? eq.location : '');
      const detail = eq
        ? eq.items.map(it => `${it.label}: ${window.facilityItemValueText(it, r.items[it.key])}`).join(' / ')
        : '';
      const abn = (r.abnormalItems || []).map(a => `${a.label}(${a.text})`).join(' / ');
      return [
        fmtDateTime(r.inspectedAt),
        r.equipmentId,
        name,
        loc,
        r.result === 'abnormal' ? '이상' : '정상',
        r.inspector || '',
        detail,
        abn,
        r.notes || '',
      ];
    });
    const csv = '\uFEFF' + [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const d = new Date();
    const a = document.createElement('a');
    a.href = url;
    a.download = `설비점검일지_${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast('CSV 파일을 내려받았습니다.');
  }

  async function onReset() {
    const ok = window.confirm('데모 데이터를 초기 상태(샘플 2건)로 되돌립니다.\n지금까지 이 브라우저에 저장한 점검 기록이 모두 지워집니다.\n계속할까요?');
    if (!ok) return;
    try {
      records = await store.reset();
      renderDashboard();
      toast('데모 데이터를 초기화했습니다.');
    } catch (err) {
      toast('초기화 실패: ' + (err && err.message ? err.message : '오류'));
    }
  }

  /* ----------------------------- 설비 점검 화면 ----------------------------- */
  function itemFieldHtml(item, idx) {
    if (item.type === 'check') {
      return `
      <div class="item" data-item="${escapeHtml(item.key)}" data-type="check">
        <div class="item-head">
          <span class="item-num">${idx + 1}</span>
          <div class="item-text">
            <div class="item-label">${escapeHtml(item.label)}</div>
            ${item.hint ? `<div class="item-hint">${escapeHtml(item.hint)}</div>` : ''}
          </div>
          <span class="item-flag" hidden>미입력</span>
        </div>
        <div class="choice" role="radiogroup" aria-label="${escapeHtml(item.label)}">
          <button type="button" class="choice-btn choice-normal" data-value="normal" aria-pressed="false">✓ 정상</button>
          <button type="button" class="choice-btn choice-abnormal" data-value="abnormal" aria-pressed="false">⚠ 이상</button>
        </div>
      </div>`;
    }
    return `
      <div class="item" data-item="${escapeHtml(item.key)}" data-type="number">
        <div class="item-head">
          <span class="item-num">${idx + 1}</span>
          <div class="item-text">
            <div class="item-label">${escapeHtml(item.label)}</div>
            <div class="item-hint">${escapeHtml(item.criterion || '')}${item.hint ? ' · ' + escapeHtml(item.hint) : ''}</div>
          </div>
          <span class="item-flag" hidden>미입력</span>
        </div>
        <div class="num-row">
          <div class="num-field">
            <input type="text" inputmode="decimal" class="num-input" autocomplete="off"
              placeholder="${escapeHtml(item.placeholder || '수치 입력')}" aria-label="${escapeHtml(item.label)}">
            <span class="num-unit">${escapeHtml(item.unit || '')}</span>
          </div>
          <span class="num-judge" hidden></span>
        </div>
      </div>`;
  }

  function renderEquipment(equip) {
    renderChrome(equip.id, equip.name, `${equip.id} · ${equip.location}`);

    const st = statusOf(equip);
    const latest = st.latest;

    let flashHtml = '';
    if (flash) {
      const cls = flash.result === 'abnormal' ? 'flash-abnormal' : 'flash-normal';
      const ic = flash.result === 'abnormal' ? '⚠' : '✅';
      flashHtml = `<div class="flash ${cls}" role="status">${ic} ${escapeHtml(flash.message)}</div>`;
    }

    let statusTodayBadge;
    if (!latest) statusTodayBadge = '<span class="badge badge-pending">점검 이력 없음</span>';
    else if (st.doneToday) statusTodayBadge = '<span class="badge badge-normal">오늘 점검 완료</span>';
    else statusTodayBadge = '<span class="badge badge-warn">오늘 미점검</span>';

    let statusBody;
    if (latest) {
      const abnLine = latest.result === 'abnormal' && latest.abnormalItems && latest.abnormalItems.length
        ? `<div class="status-abn">⚠ 이상 항목: ${latest.abnormalItems.map(a => escapeHtml(a.label + ' (' + a.text + ')')).join(', ')}</div>`
        : '';
      statusBody = `
        <dl class="status-grid">
          <div><dt>최근 점검일시</dt><dd>${fmtDateTime(latest.inspectedAt)}</dd></div>
          <div><dt>점검자</dt><dd>${escapeHtml(latest.inspector || '—')}</dd></div>
          <div><dt>판정 결과</dt><dd>${resultBadge(latest.result)}</dd></div>
          <div><dt>오늘 상태</dt><dd>${st.doneToday ? '오늘 점검 완료' : '오늘 미점검'}</dd></div>
          <div class="wide"><dt>비고</dt><dd>${latest.notes ? escapeHtml(latest.notes) : '<span class="muted">—</span>'}</dd></div>
        </dl>
        ${abnLine}`;
    } else {
      statusBody = `<p class="status-empty">아직 점검 기록이 없습니다. 아래 점검 항목을 입력해 첫 점검을 남겨 주세요.</p>`;
    }

    const itemsHtml = equip.items.map((it, i) => itemFieldHtml(it, i)).join('');
    const lastInspector = getLastInspector();

    els.main.innerHTML = `
      ${flashHtml}
      <section class="card hero">
        <div class="hero-icon" style="background:${equip.tint}">${equip.icon}</div>
        <div class="hero-text">
          <span class="hero-code">${escapeHtml(equip.id)}</span>
          <h2 class="hero-name">${escapeHtml(equip.name)}</h2>
          <p class="hero-loc">📍 ${escapeHtml(equip.location)}</p>
        </div>
      </section>

      <section class="card status-card" aria-label="최근 점검 현황">
        <div class="card-head"><h3>최근 점검 현황</h3>${statusTodayBadge}</div>
        ${statusBody}
      </section>

      <form id="inspectForm" novalidate>
        <section class="card form-card">
          <div class="card-head"><h3>점검 항목</h3><span class="hint">모든 항목 입력 필수</span></div>
          ${itemsHtml}
        </section>

        <section class="card form-card">
          <div class="card-head"><h3>점검자 정보</h3><span class="hint">제출 시각으로 점검 일시 자동 기록</span></div>
          <label class="field" for="inspector">
            <span class="field-label">점검자 이름 <span class="req">*</span></span>
            <input type="text" id="inspector" class="text-input" autocomplete="name" placeholder="예: 김설비" value="${escapeHtml(lastInspector)}" maxlength="30">
          </label>
          <label class="field" for="notes">
            <span class="field-label">특이사항(비고)</span>
            <textarea id="notes" class="textarea" rows="3" placeholder="이상 항목 내용, 조치 사항, 정비 요청 등을 적어 주세요." maxlength="500"></textarea>
          </label>
        </section>
      </form>

      <div class="submit-bar">
        <div class="submit-inner">
          <div class="submit-judge">
            <span class="judge-k">예상 판정</span>
            <span id="liveJudge" class="badge badge-pending">미입력</span>
          </div>
          <button type="submit" form="inspectForm" class="btn btn-primary" id="submitBtn">점검 완료 제출</button>
        </div>
      </div>
    `;

    bindForm(equip);
  }

  function bindForm(equip) {
    const form = document.getElementById('inspectForm');
    const inspectorInput = document.getElementById('inspector');
    const notesInput = document.getElementById('notes');
    const liveJudge = document.getElementById('liveJudge');
    const submitBtn = document.getElementById('submitBtn');

    const formValues = {};

    function computeFormState() {
      const missing = [];
      const values = {};
      for (const item of equip.items) {
        const raw = formValues[item.key];
        if (item.type === 'check') {
          if (raw !== 'normal' && raw !== 'abnormal') missing.push(item.key);
          else values[item.key] = raw;
        } else {
          if (raw === undefined || raw === '') missing.push(item.key);
          else if (!window.isValidNumberValue(raw)) missing.push(item.key);
          else values[item.key] = Number(String(raw).trim().replace(',', '.'));
        }
      }
      let result = null;
      if (!missing.length) {
        result = window.evaluateFacilityRecord(equip, values).length ? 'abnormal' : 'normal';
      }
      return { missing, values, result };
    }

    function updateLiveJudge() {
      const state = computeFormState();
      if (state.missing.length) {
        liveJudge.textContent = '미입력';
        liveJudge.className = 'badge badge-pending';
      } else if (state.result === 'abnormal') {
        liveJudge.textContent = '⚠ 이상';
        liveJudge.className = 'badge badge-abnormal';
      } else {
        liveJudge.textContent = '✓ 정상';
        liveJudge.className = 'badge badge-normal';
      }
    }

    form.addEventListener('click', ev => {
      const btn = ev.target.closest('.choice-btn');
      if (!btn || !form.contains(btn)) return;
      const itemEl = btn.closest('.item');
      const key = itemEl.dataset.item;
      itemEl.querySelectorAll('.choice-btn').forEach(b => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      formValues[key] = btn.dataset.value;
      itemEl.classList.remove('missing');
      const flag = itemEl.querySelector('.item-flag');
      if (flag) flag.hidden = true;
      updateLiveJudge();
    });

    form.addEventListener('input', ev => {
      const target = ev.target;
      if (target.classList && target.classList.contains('num-input')) {
        const itemEl = target.closest('.item');
        const key = itemEl.dataset.item;
        const itemDef = equip.items.find(i => i.key === key);
        const raw = target.value.trim().replace(',', '.');
        formValues[key] = raw;
        const judge = itemEl.querySelector('.num-judge');
        const flag = itemEl.querySelector('.item-flag');
        if (raw === '') {
          judge.hidden = true;
          judge.className = 'num-judge';
          judge.textContent = '';
        } else if (!window.isValidNumberValue(raw)) {
          judge.hidden = false;
          judge.className = 'num-judge high';
          judge.textContent = '숫자만 입력';
        } else {
          const ab = window.isNumberAbnormalItem(itemDef, raw);
          judge.hidden = false;
          judge.className = 'num-judge ' + (ab ? 'high' : 'ok');
          judge.textContent = ab ? '기준 이탈 · 이상' : '기준 범위 정상';
          itemEl.classList.remove('missing');
          if (flag) flag.hidden = true;
        }
        updateLiveJudge();
      } else if (target.id === 'inspector') {
        const field = target.closest('.field');
        if (field && target.value.trim()) field.classList.remove('missing');
      }
    });

    form.addEventListener('submit', async ev => {
      ev.preventDefault();

      // 이전 표시 초기화
      form.querySelectorAll('.item.missing').forEach(el => el.classList.remove('missing'));
      form.querySelectorAll('.item-flag').forEach(el => { el.hidden = true; });
      const inspField = inspectorInput.closest('.field');
      if (inspField) inspField.classList.remove('missing');

      const state = computeFormState();
      let hasError = false;

      for (const key of state.missing) {
        const itemEl = form.querySelector(`.item[data-item="${key}"]`);
        if (!itemEl) continue;
        const itemDef = equip.items.find(i => i.key === key);
        const flag = itemEl.querySelector('.item-flag');
        itemEl.classList.add('missing');
        if (flag) {
          const raw = formValues[key];
          const isBadNumber = itemDef && itemDef.type === 'number' && raw !== undefined && raw !== '' && !window.isValidNumberValue(raw);
          flag.textContent = isBadNumber ? '숫자 오류' : '미입력';
          flag.hidden = false;
        }
        hasError = true;
      }

      if (hasError) {
        const first = form.querySelector('.item.missing');
        if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
        toast('미입력 항목을 확인해 주세요.');
        return;
      }

      const inspector = inspectorInput.value.trim();
      if (!inspector) {
        if (inspField) inspField.classList.add('missing');
        inspectorInput.focus();
        inspectorInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        toast('점검자 이름을 입력해 주세요.');
        return;
      }

      const notes = notesInput.value.trim();
      const abnormalItems = window.evaluateFacilityRecord(equip, state.values);
      const record = {
        id: 'rec_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        equipmentId: equip.id,
        equipmentName: equip.name,
        location: equip.location,
        inspectedAt: new Date().toISOString(),
        inspector,
        items: state.values,
        abnormalItems,
        result: abnormalItems.length ? 'abnormal' : 'normal',
        notes,
      };

      submitBtn.disabled = true;
      submitBtn.textContent = '저장 중…';
      try {
        const saved = await store.add(record);
        records.push(saved || record);
        saveLastInspector(inspector);
        flash = {
          result: record.result,
          message: `점검 완료 제출 — 판정 ${record.result === 'abnormal' ? '이상' : '정상'} · ${fmtDateTime(record.inspectedAt)} 저장`,
        };
        renderEquipment(equip);
        window.scrollTo({ top: 0, behavior: 'auto' });
        toast(record.result === 'abnormal' ? '점검 제출 완료 · 이상 항목 있음' : '점검 제출 완료 · 정상');
      } catch (err) {
        submitBtn.disabled = false;
        submitBtn.textContent = '점검 완료 제출';
        toast('저장 실패: ' + (err && err.message ? err.message : '오류'));
      }
    });
  }

  /* ----------------------------- 없는 설비 ----------------------------- */
  function renderNotFound(rawId) {
    renderChrome('', '알 수 없는 설비', '등록되지 않은 QR 코드');
    const links = EQUIPMENTS.map(e =>
      `<a class="btn btn-outline" href="?id=${encodeURIComponent(e.id)}">${e.icon} ${escapeHtml(e.name)} <span class="btn-code">${escapeHtml(e.id)}</span></a>`
    ).join('');
    els.main.innerHTML = `
      <section class="card notfound">
        <div class="notfound-ic">🔍</div>
        <h2>등록되지 않은 설비 코드입니다</h2>
        <p class="notfound-code">요청 코드: <b>${escapeHtml(rawId)}</b></p>
        <p class="notfound-desc">이 데모에는 아래 3개 설비가 등록되어 있습니다.</p>
        <div class="notfound-links">${links}</div>
        <a class="btn btn-primary btn-block" href="?mode=dashboard">📊 전체 현황으로 이동</a>
      </section>`;
  }

  /* ------------------------------ 라우팅 ------------------------------ */
  function route() {
    const params = new URLSearchParams(window.location.search);
    const id = (params.get('id') || '').trim();
    if (id) {
      const equip = eqById(id.toUpperCase());
      if (equip) renderEquipment(equip);
      else renderNotFound(id);
      return;
    }
    // ?mode=dashboard 또는 파라미터 없는 루트 → 대시보드
    renderDashboard();
  }

  async function boot() {
    flash = null;
    try {
      records = await store.list();
    } catch (err) {
      records = [];
      toast('기록을 불러오지 못했습니다: ' + (err && err.message ? err.message : '오류'));
    }
    route();
  }

  boot();
})();
