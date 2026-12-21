/**
 * 설비 QR 점검 앱 (순수 JS)
 *
 * 라우팅
 *  - ?id=<설비코드>     : 설비 점검 입력 화면 (예: ?id=TR-01)
 *  - ?mode=dashboard    : 설비 목록 (파라미터 없이 루트로 들어와도 설비 목록)
 *  - ?mode=history      : 전체 점검 이력
 *  - ?mode=qr           : 설비별 QR코드
 */
(function () {
  'use strict';

  const CFG = window.FACILITY_CONFIG || {};
  const EQUIPMENTS = window.FACILITY_EQUIPMENTS || [];
  const RESULT_LABELS = window.FACILITY_RESULT_LABELS || { normal: '정상', replace: '교체', repair: '보수', caution: '주의' };
  const RESULT_ORDER = window.FACILITY_RESULT_ORDER || ['normal', 'replace', 'repair', 'caution'];
  const CATEGORIES = window.FACILITY_CATEGORIES || ['기계', '전기', '소방', '시설'];
  const GUBUNS = window.FACILITY_GUBUNS || ['', '소음', '누수', '누유', '온도이상', '작동불량', '노후화', '기타'];
  const store = window.createFacilityStore();
  const IS_SERVER = window.FACILITY_STORE_MODE === 'server';
  const SITE_TITLE = CFG.SITE_TITLE || '설비 점검';
  const INSPECTOR_KEY = CFG.INSPECTOR_KEY || 'facility-qr-demo:lastInspector';

  let records = [];
  let flash = null;
  let dashCategory = '전체';
  let historyFilter = { category: '전체', equipmentId: 'all', from: '', to: '' };
  let modalBound = false;

  const els = {
    main: document.getElementById('main'),
    toast: document.getElementById('toast'),
    nav: document.getElementById('topNav'),
    modeChip: document.getElementById('modeChip'),
    modal: document.getElementById('photoModal'),
    modalBody: document.getElementById('photoModalBody'),
    modalClose: document.getElementById('photoModalClose'),
  };

  /* ------------------------------ 유틸 ------------------------------ */
  const pad2 = n => String(n).padStart(2, '0');
  const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

  function escapeHtml(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c]);
  }

  function localDateStr(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function todayStr() { return localDateStr(new Date()); }

  function dateFromIso(iso) {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : localDateStr(d);
  }

  function dateKo(dateStr) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return dateStr || '';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return `${dateStr} (${WEEKDAYS[dt.getDay()]})`;
  }

  function sortDesc(list) {
    return [...list].sort((a, b) => new Date(b.inspectedAt).getTime() - new Date(a.inspectedAt).getTime());
  }

  function equipmentById(id) {
    return EQUIPMENTS.find(e => e.id === id) || null;
  }

  function equipmentCategory(eq) {
    return (eq && eq.category) || '기타';
  }

  function categoryOfRecord(r) {
    if (r.category) return r.category;
    const eq = equipmentById(r.equipmentId);
    return equipmentCategory(eq);
  }

  function latestOf(equipId) {
    return sortDesc(records.filter(r => r.equipmentId === equipId))[0] || null;
  }

  function resultLabel(result) {
    return RESULT_LABELS[result] || RESULT_LABELS.normal;
  }

  function resultText(result, extraClass) {
    const key = Object.prototype.hasOwnProperty.call(RESULT_LABELS, result) ? result : 'normal';
    return `<span class="result-text result-${key}${extraClass ? ' ' + extraClass : ''}">${escapeHtml(resultLabel(key))}</span>`;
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

  function siteBaseUrl() {
    return window.location.origin + window.location.pathname;
  }

  function equipUrl(id) {
    return siteBaseUrl() + '?id=' + encodeURIComponent(id);
  }

  /* ---------------------- 공통 크롬(상단 헤더·탭·모달) ---------------------- */
  function renderChrome(activeNav, docTitle) {
    if (els.nav) {
      els.nav.querySelectorAll('.nav-link').forEach(a => {
        const on = a.dataset.nav === activeNav;
        a.classList.toggle('active', on);
        if (on) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
    }
    if (els.modeChip) {
      els.modeChip.innerHTML = `<span class="dot" aria-hidden="true"></span>${IS_SERVER ? '서버 저장' : '데모 모드'}`;
      els.modeChip.classList.toggle('server', IS_SERVER);
      els.modeChip.title = IS_SERVER
        ? 'Google Apps Script 웹앱에 저장 중'
        : '이 브라우저(localStorage)에만 저장하는 데모입니다';
    }
    document.title = docTitle ? `${docTitle} - ${SITE_TITLE}` : SITE_TITLE;
  }

  function bindModalOnce() {
    if (modalBound || !els.modal) return;
    modalBound = true;
    els.modal.addEventListener('click', ev => {
      if (ev.target === els.modal || ev.target === els.modalClose || ev.target.closest('#photoModalClose')) closePhotoModal();
    });
    document.addEventListener('keydown', ev => {
      if (ev.key === 'Escape' && !els.modal.hidden) closePhotoModal();
    });
  }

  function openPhotoModal(photos) {
    if (!els.modal || !photos || !photos.length) return;
    bindModalOnce();
    els.modalBody.innerHTML = photos.map((src, i) =>
      `<img src="${escapeHtml(src)}" alt="점검 사진 ${i + 1}" class="modal-img">`
    ).join('');
    els.modal.hidden = false;
    document.body.classList.add('modal-open');
  }

  function closePhotoModal() {
    if (!els.modal) return;
    els.modal.hidden = true;
    els.modalBody.innerHTML = '';
    document.body.classList.remove('modal-open');
  }

  /* ------------------------------ 설비 목록 ------------------------------ */
  function categoryCountsEquip() {
    const counts = { '전체': EQUIPMENTS.length };
    CATEGORIES.forEach(c => { counts[c] = 0; });
    EQUIPMENTS.forEach(e => {
      const c = equipmentCategory(e);
      counts[c] = (counts[c] || 0) + 1;
    });
    return counts;
  }

  function filterTabsHtml(active, counts) {
    const items = ['전체', ...CATEGORIES];
    return items.map(cat =>
      `<button type="button" class="filter-tab${cat === active ? ' active' : ''}" role="tab" aria-selected="${cat === active}" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)} <span class="tab-count">${counts[cat] || 0}</span></button>`
    ).join('');
  }

  function equipRowHtml(eq) {
    const latest = latestOf(eq.id);
    const latestDate = latest ? (latest.inspectedDate || dateFromIso(latest.inspectedAt)) : '';
    return `
      <tr class="eq-row">
        <td data-label="설비코드" class="cell-code">${escapeHtml(eq.id)}</td>
        <td data-label="설비명" class="cell-name"><a class="eq-name-link" href="?id=${encodeURIComponent(eq.id)}">${escapeHtml(eq.name)}</a></td>
        <td data-label="설비 종류">${escapeHtml(eq.type || '-')}</td>
        <td data-label="설치 위치">${escapeHtml(eq.location || '-')}</td>
        <td data-label="설치년도">${eq.installYear ? escapeHtml(eq.installYear) : '-'}</td>
        <td data-label="최근 점검" class="cell-date">${latestDate ? escapeHtml(latestDate) : '-'}</td>
        <td data-label="결과" class="cell-result">${latest ? resultText(latest.result) : '<span class="muted">-</span>'}</td>
        <td class="col-action" data-label=""><a class="btn btn-primary btn-sm" href="?id=${encodeURIComponent(eq.id)}">점검하기</a></td>
      </tr>`;
  }

  function renderDashboard() {
    renderChrome('dashboard', '');
    const counts = categoryCountsEquip();
    const visible = dashCategory === '전체' ? EQUIPMENTS : EQUIPMENTS.filter(e => equipmentCategory(e) === dashCategory);

    const groupOrder = [...CATEGORIES];
    if (dashCategory !== '전체' && !groupOrder.includes(dashCategory)) groupOrder.push(dashCategory);

    let rowsHtml = '';
    let groupCount = 0;
    for (const cat of groupOrder) {
      const list = visible.filter(e => equipmentCategory(e) === cat);
      if (!list.length) continue;
      groupCount++;
      rowsHtml += `<tr class="group-row"><td colspan="8">${escapeHtml(cat)} <span class="group-count">${list.length}</span></td></tr>`;
      rowsHtml += list.map(equipRowHtml).join('');
    }
    if (!groupCount) {
      rowsHtml = `<tr class="empty-row"><td colspan="8">표시할 설비가 없습니다.</td></tr>`;
    }

    const resetBtnHtml = IS_SERVER ? '' : '<button type="button" class="btn btn-outline btn-danger btn-sm" id="resetBtn">데모 초기화</button>';
    const footnote = IS_SERVER
      ? '서버 저장 모드 — Google Apps Script 웹앱에 기록을 저장하고 있습니다.'
      : '데모 모드 — 점검 기록은 이 브라우저(localStorage)에만 저장됩니다. 다른 기기와 공유되지 않습니다.';

    els.main.innerHTML = `
      <section class="card list-card" aria-label="설비 목록">
        <div class="toolbar">
          <div class="filter-tabs" id="dashTabs" role="tablist" aria-label="분야 필터">${filterTabsHtml(dashCategory, counts)}</div>
          <div class="toolbar-actions">
            <a class="btn btn-outline btn-sm" href="?mode=qr">QR코드</a>
            <button type="button" class="btn btn-outline btn-sm" id="csvBtn">CSV 내보내기</button>
            ${resetBtnHtml}
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table equip-table">
            <thead>
              <tr>
                <th>설비코드</th>
                <th>설비명</th>
                <th>설비 종류</th>
                <th>설치 위치</th>
                <th>설치년도</th>
                <th>최근 점검</th>
                <th>결과</th>
                <th class="col-action"><span class="sr-only">점검하기</span></th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </section>
      <p class="footnote">${footnote}</p>
    `;

    els.main.querySelectorAll('#dashTabs .filter-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        dashCategory = btn.dataset.cat;
        renderDashboard();
        const again = els.main.querySelector(`#dashTabs .filter-tab[data-cat="${dashCategory}"]`);
        if (again) again.focus();
      });
    });

    const csvBtn = document.getElementById('csvBtn');
    if (csvBtn) csvBtn.addEventListener('click', () => {
      const list = sortDesc(records);
      downloadCsv(list, '설비점검일지');
      toast(`${list.length}건의 점검 기록을 CSV로 내려받았습니다.`);
    });

    const resetBtn = document.getElementById('resetBtn');
    if (resetBtn) resetBtn.addEventListener('click', onReset);
  }

  async function onReset() {
    const ok = window.confirm('데모 데이터를 초기 상태(샘플 기록)로 되돌립니다.\n지금까지 이 브라우저에 저장한 점검 기록이 모두 지워집니다.\n계속할까요?');
    if (!ok) return;
    try {
      records = await store.reset();
      flash = null;
      renderDashboard();
      toast('데모 데이터를 초기화했습니다.');
    } catch (err) {
      toast('초기화 실패: ' + (err && err.message ? err.message : '오류'));
    }
  }

  /* ------------------------------- CSV ------------------------------- */
  function csvCell(value) {
    let s = value === undefined || value === null ? '' : String(value);
    // 엑셀 수식 인젝션 방지
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function metricsText(record) {
    const eq = equipmentById(record.equipmentId);
    const metrics = (eq && eq.metrics) || [];
    return metrics.map(m => {
      const v = record.metrics ? record.metrics[m.key] : undefined;
      if (v === undefined || v === null || v === '') return '';
      return `${m.label}: ${window.facilityMetricValueText(m, v)}`;
    }).filter(Boolean).join(' / ');
  }

  function downloadCsv(list, baseName) {
    const header = ['점검일자', '분야', '설비코드', '설비명', '설치위치', '구분', '내용', '특이사항', '점검자', '결과', '수치체크', '사진수'];
    const rows = list.map(r => {
      const eq = equipmentById(r.equipmentId);
      return [
        r.inspectedDate || dateFromIso(r.inspectedAt),
        categoryOfRecord(r),
        r.equipmentId,
        r.equipmentName || (eq ? eq.name : ''),
        r.location || (eq ? eq.location : ''),
        r.gubun || '',
        r.content || '',
        r.notes || '',
        r.inspector || '',
        resultLabel(r.result),
        metricsText(r),
        (r.photos || []).length,
      ];
    });
    const csv = '\uFEFF' + [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const d = new Date();
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseName}_${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  /* ---------------------------- 전체 점검 이력 ---------------------------- */
  function filteredHistory() {
    const f = historyFilter;
    return sortDesc(records.filter(r => {
      if (f.category !== '전체' && categoryOfRecord(r) !== f.category) return false;
      if (f.equipmentId !== 'all' && r.equipmentId !== f.equipmentId) return false;
      const d = r.inspectedDate || dateFromIso(r.inspectedAt);
      if (f.from && d < f.from) return false;
      if (f.to && d > f.to) return false;
      return true;
    }));
  }

  function photoBadgeHtml(r) {
    const n = (r.photos || []).length;
    if (!n) return '';
    return `<button type="button" class="photo-badge" data-record-id="${escapeHtml(r.id)}" aria-label="점검 사진 ${n}장 보기">사진 ${n}</button>`;
  }

  function metricLineHtml(r) {
    const text = metricsText(r);
    return text ? `<div class="cell-metric">${escapeHtml(text)}</div>` : '';
  }

  function renderHistory() {
    renderChrome('history', '전체 점검 이력');
    if (historyFilter.category !== '전체') {
      const sel = equipmentById(historyFilter.equipmentId);
      if (sel && equipmentCategory(sel) !== historyFilter.category) historyFilter.equipmentId = 'all';
    }
    const counts = { '전체': records.length };
    CATEGORIES.forEach(c => { counts[c] = 0; });
    records.forEach(r => {
      const c = categoryOfRecord(r);
      counts[c] = (counts[c] || 0) + 1;
    });

    const list = filteredHistory();
    const categoryEquipments = historyFilter.category === '전체'
      ? EQUIPMENTS
      : EQUIPMENTS.filter(e => equipmentCategory(e) === historyFilter.category);
    const equipOptions = categoryEquipments.map(e =>
      `<option value="${escapeHtml(e.id)}"${historyFilter.equipmentId === e.id ? ' selected' : ''}>${escapeHtml(e.id)} · ${escapeHtml(e.name)}</option>`
    ).join('');

    const rowsHtml = list.length ? list.map(r => {
      const eq = equipmentById(r.equipmentId);
      const name = r.equipmentName || (eq ? eq.name : r.equipmentId);
      return `
        <tr>
          <td data-label="점검일자" class="cell-date nowrap">${escapeHtml(r.inspectedDate || dateFromIso(r.inspectedAt))}</td>
          <td data-label="설비" class="cell-equip"><a class="eq-name-link" href="?id=${encodeURIComponent(r.equipmentId)}">${escapeHtml(name)}</a> <span class="cell-code-inline">${escapeHtml(r.equipmentId)}</span></td>
          <td data-label="구분">${r.gubun ? escapeHtml(r.gubun) : '-'}</td>
          <td data-label="내용" class="cell-content">${r.content ? escapeHtml(r.content) : '-'}${metricLineHtml(r)}${photoBadgeHtml(r)}</td>
          <td data-label="특이사항" class="cell-notes">${r.notes ? escapeHtml(r.notes) : '-'}</td>
          <td data-label="점검자">${r.inspector ? escapeHtml(r.inspector) : '-'}</td>
          <td data-label="결과" class="cell-result">${resultText(r.result)}</td>
        </tr>`;
    }).join('') : `<tr class="empty-row"><td colspan="7">조건에 맞는 점검 이력이 없습니다.</td></tr>`;

    els.main.innerHTML = `
      <section class="card" aria-label="전체 점검 이력">
        <div class="page-head">
          <div>
            <h1 class="card-title">전체 점검 이력</h1>
            <p class="card-sub">모든 설비의 점검 기록입니다. 최근 순으로 표시됩니다.</p>
          </div>
          <span class="count-text">총 ${list.length}건</span>
        </div>
        <div class="filter-tabs" id="histTabs" role="tablist" aria-label="분야 필터">${filterTabsHtml(historyFilter.category, counts)}</div>
        <div class="history-filter-row">
          <div class="filter-field grow">
            <label class="filter-label" for="hEquip">설비</label>
            <select id="hEquip" class="input select">
              <option value="all"${historyFilter.equipmentId === 'all' ? ' selected' : ''}>전체 설비</option>
              ${equipOptions}
            </select>
          </div>
          <div class="filter-field">
            <label class="filter-label" for="hFrom">시작일</label>
            <input type="date" id="hFrom" class="input" value="${escapeHtml(historyFilter.from)}">
          </div>
          <div class="filter-field">
            <label class="filter-label" for="hTo">종료일</label>
            <input type="date" id="hTo" class="input" value="${escapeHtml(historyFilter.to)}">
          </div>
          <div class="filter-field filter-field-btn">
            <span class="filter-label">&nbsp;</span>
            <button type="button" class="btn btn-primary" id="historyCsvBtn">엑셀(CSV) 다운로드</button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table history-table">
            <thead>
              <tr>
                <th>점검일자</th>
                <th>설비</th>
                <th>구분</th>
                <th>내용</th>
                <th>특이사항</th>
                <th>점검자</th>
                <th>결과</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </section>
    `;

    els.main.querySelectorAll('#histTabs .filter-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        historyFilter.category = btn.dataset.cat;
        if (historyFilter.category !== '전체') {
          const eq = equipmentById(historyFilter.equipmentId);
          if (eq && equipmentCategory(eq) !== historyFilter.category) historyFilter.equipmentId = 'all';
        }
        renderHistory();
        const again = els.main.querySelector(`#histTabs .filter-tab[data-cat="${historyFilter.category}"]`);
        if (again) again.focus();
      });
    });

    const equipSel = document.getElementById('hEquip');
    equipSel.addEventListener('change', () => {
      historyFilter.equipmentId = equipSel.value;
      renderHistory();
    });
    const fromInput = document.getElementById('hFrom');
    const toInput = document.getElementById('hTo');
    fromInput.addEventListener('change', () => { historyFilter.from = fromInput.value; renderHistory(); });
    toInput.addEventListener('change', () => { historyFilter.to = toInput.value; renderHistory(); });

    document.getElementById('historyCsvBtn').addEventListener('click', () => {
      const current = filteredHistory();
      downloadCsv(current, '설비점검일지');
      toast(`${current.length}건의 점검 이력을 CSV로 내려받았습니다.`);
    });

    els.main.querySelectorAll('.photo-badge').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = records.find(r => r.id === btn.dataset.recordId);
        if (rec) openPhotoModal(rec.photos || []);
      });
    });
  }

  /* ------------------------------ QR코드 탭 ------------------------------ */
  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* fallback below */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) {
      return false;
    }
  }

  function renderQr() {
    renderChrome('qr', 'QR코드');
    const base = siteBaseUrl();
    const urlHtml = u => escapeHtml(u).replace(/\?/, '<wbr>?');

    const cards = EQUIPMENTS.map(eq => {
      const url = equipUrl(eq.id);
      return `
        <div class="qr-card">
          <div class="qr-img-wrap"><img class="qr-img" src="qr/qr_${escapeHtml(eq.id)}.png" alt="${escapeHtml(eq.name)} QR코드" loading="lazy"></div>
          <div class="qr-info">
            <div class="qr-name">${escapeHtml(eq.name)} <span class="qr-code-label">${escapeHtml(eq.id)}</span></div>
            <div class="qr-meta">${escapeHtml(eq.category)} · ${escapeHtml(eq.type)} · ${escapeHtml(eq.location)}</div>
            <div class="qr-url">${urlHtml(url)}</div>
            <div class="qr-actions">
              <a class="btn btn-primary btn-sm" href="?id=${encodeURIComponent(eq.id)}">점검 화면</a>
              <button type="button" class="btn btn-outline btn-sm js-copy" data-url="${escapeHtml(url)}">링크 복사</button>
              <a class="btn btn-outline btn-sm" href="qr/qr_${escapeHtml(eq.id)}.png" target="_blank" rel="noopener">이미지 열기</a>
            </div>
          </div>
        </div>`;
    }).join('');

    const dashboardUrl = base + '?mode=dashboard';
    const dashboardCard = `
      <div class="qr-card qr-card-wide">
        <div class="qr-img-wrap"><img class="qr-img" src="qr/qr_dashboard.png" alt="전체 설비 목록 QR코드" loading="lazy"></div>
        <div class="qr-info">
          <div class="qr-name">전체 설비 목록 <span class="qr-code-label">DASHBOARD</span></div>
          <div class="qr-meta">설비 점검 · 설비 목록 화면</div>
          <div class="qr-url">${urlHtml(dashboardUrl)}</div>
          <div class="qr-actions">
            <a class="btn btn-primary btn-sm" href="?mode=dashboard">설비 목록</a>
            <button type="button" class="btn btn-outline btn-sm js-copy" data-url="${escapeHtml(dashboardUrl)}">링크 복사</button>
            <a class="btn btn-outline btn-sm" href="qr/qr_dashboard.png" target="_blank" rel="noopener">이미지 열기</a>
          </div>
        </div>
      </div>`;

    els.main.innerHTML = `
      <section class="card" aria-label="설비 QR코드">
        <div class="page-head">
          <div>
            <h1 class="card-title">설비 QR코드</h1>
            <p class="card-sub">설비에 부착된 QR코드를 스캔하면 해당 설비의 점검 화면이 바로 열립니다.</p>
          </div>
        </div>
        <div class="qr-grid">${cards}${dashboardCard}</div>
      </section>
    `;

    els.main.querySelectorAll('.js-copy').forEach(btn => {
      btn.addEventListener('click', async () => {
        const ok = await copyText(btn.dataset.url);
        toast(ok ? 'QR 링크를 복사했습니다.' : '복사에 실패했습니다. 링크를 길게 눌러 복사해 주세요.');
      });
    });

    els.main.querySelectorAll('.qr-img').forEach(img => {
      img.addEventListener('error', () => {
        const wrap = img.closest('.qr-img-wrap');
        if (wrap) wrap.innerHTML = '<span class="qr-missing">QR 이미지 없음</span>';
      });
    });
  }

  /* --------------------------- 설비 점검 화면 --------------------------- */
  function readAndResizeImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('이미지 파일이 아닙니다.'));
        img.onload = () => {
          const MAX = 640;
          const scale = Math.min(1, MAX / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
          const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
          const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.6));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function detailHistoryHtml(equip) {
    const list = sortDesc(records.filter(r => r.equipmentId === equip.id));
    if (!list.length) {
      return '<tr class="empty-row"><td colspan="6">아직 점검 이력이 없습니다.</td></tr>';
    }
    return list.map(r => `
      <tr>
        <td data-label="점검일자" class="cell-date nowrap">${escapeHtml(r.inspectedDate || dateFromIso(r.inspectedAt))}</td>
        <td data-label="점검자">${r.inspector ? escapeHtml(r.inspector) : '-'}</td>
        <td data-label="구분">${r.gubun ? escapeHtml(r.gubun) : '-'}</td>
        <td data-label="내용" class="cell-content">${r.content ? escapeHtml(r.content) : '-'}${metricLineHtml(r)}${photoBadgeHtml(r)}</td>
        <td data-label="특이사항" class="cell-notes">${r.notes ? escapeHtml(r.notes) : '-'}</td>
        <td data-label="결과" class="cell-result">${resultText(r.result)}</td>
      </tr>`).join('');
  }

  function renderEquipment(equip) {
    const metaText = `${equip.id} / ${equip.type} / ${equip.location} / ${equip.installYear}년 설치`;
    renderChrome('dashboard', `${equip.name} 점검`);

    const gubunOptions = GUBUNS.map(g =>
      `<option value="${escapeHtml(g)}">${g ? escapeHtml(g) : '선택 안 함'}</option>`
    ).join('');

    const resultButtons = RESULT_ORDER.map(key =>
      `<button type="button" class="result-opt result-opt-${key}" data-result="${key}" aria-pressed="false">${escapeHtml(resultLabel(key))}</button>`
    ).join('');

    const metrics = equip.metrics || [];
    const metricsHtml = metrics.length ? `
      <div class="form-field">
        <span class="form-label">수치 체크 <span class="label-sub">(선택 · 비워 두어도 됩니다)</span></span>
        <div class="metric-grid">
          ${metrics.map(m => `
            <div class="metric-item" data-metric="${escapeHtml(m.key)}">
              <label class="metric-label" for="metric_${escapeHtml(m.key)}">${escapeHtml(m.label)} <span class="metric-crit">${escapeHtml(m.criterion || window.facilityRangeText(m))}</span></label>
              <div class="input-unit">
                <input type="text" inputmode="decimal" autocomplete="off" class="input metric-input" id="metric_${escapeHtml(m.key)}" data-metric="${escapeHtml(m.key)}" placeholder="${escapeHtml(m.placeholder || '수치 입력')}">
                <span class="unit">${escapeHtml(m.unit || '')}</span>
              </div>
              <p class="metric-feedback" data-feedback="${escapeHtml(m.key)}" aria-live="polite"></p>
            </div>`).join('')}
        </div>
      </div>` : '';

    let flashHtml = '';
    if (flash) {
      flashHtml = `<div class="flash flash-${escapeHtml(flash.result)}" role="status">${escapeHtml(flash.message)}</div>`;
    }

    const lastInspector = getLastInspector();

    els.main.innerHTML = `
      ${flashHtml}
      <section class="card form-card" aria-label="${escapeHtml(equip.name)} 점검 입력">
        <div class="equip-head">
          <h1 class="equip-title">${escapeHtml(equip.name)}</h1>
          <p class="equip-meta">${escapeHtml(metaText)}</p>
        </div>
        <form id="inspectForm" novalidate>
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label" for="inspDate">점검일자</label>
              <input type="date" id="inspDate" class="input" value="${todayStr()}" required>
            </div>
            <div class="form-field">
              <label class="form-label" for="inspector">점검자</label>
              <input type="text" id="inspector" class="input" placeholder="점검자 이름" value="${escapeHtml(lastInspector)}" maxlength="30" autocomplete="name">
            </div>
          </div>

          <div class="form-field">
            <span class="form-label">점검 결과</span>
            <div class="result-picker" id="resultPicker" role="radiogroup" aria-label="점검 결과">${resultButtons}</div>
          </div>

          <div class="form-field">
            <label class="form-label" for="gubun">구분</label>
            <select id="gubun" class="input select">${gubunOptions}</select>
          </div>

          ${metricsHtml}

          <div class="form-field">
            <label class="form-label" for="content">내용</label>
            <textarea id="content" class="input textarea" rows="4" placeholder="점검·보수한 내용을 입력하세요" maxlength="1000"></textarea>
          </div>

          <div class="form-field">
            <label class="form-label" for="notes">특이사항</label>
            <textarea id="notes" class="input textarea" rows="3" placeholder="특이사항이 있으면 입력하세요" maxlength="500"></textarea>
          </div>

          <div class="form-field">
            <label class="form-label" for="photoInput">사진 <span class="label-sub">(최대 3장, 첨부할 때 그림을 그릴 수 있습니다)</span></label>
            <div class="file-row">
              <label class="file-btn">사진 선택<input type="file" id="photoInput" class="sr-only" accept="image/*" multiple></label>
              <span class="file-hint" id="photoCount">0 / 3장</span>
            </div>
            <div class="photo-thumbs" id="photoThumbs"></div>
          </div>

          <div class="form-actions">
            <button type="submit" class="btn btn-primary" id="saveBtn">점검 결과 저장</button>
            <a class="btn btn-outline" href="?mode=dashboard">목록으로</a>
          </div>
        </form>
      </section>

      <section class="card history-card" id="historyCard" aria-label="이 설비의 점검 이력">
        <div class="card-head">
          <div>
            <h2 class="card-title">이 설비의 점검 이력</h2>
            <p class="card-sub">최근 순으로 표시됩니다.</p>
          </div>
          <span class="count-text">${sortDesc(records.filter(r => r.equipmentId === equip.id)).length}건</span>
        </div>
        <div class="table-wrap">
          <table class="data-table detail-history-table">
            <thead>
              <tr>
                <th>점검일자</th>
                <th>점검자</th>
                <th>구분</th>
                <th>내용</th>
                <th>특이사항</th>
                <th>결과</th>
              </tr>
            </thead>
            <tbody>${detailHistoryHtml(equip)}</tbody>
          </table>
        </div>
      </section>
    `;

    els.main.querySelectorAll('.photo-badge').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = records.find(r => r.id === btn.dataset.recordId);
        if (rec) openPhotoModal(rec.photos || []);
      });
    });

    bindForm(equip, metrics);
  }

  function bindForm(equip, metrics) {
    const form = document.getElementById('inspectForm');
    const dateInput = document.getElementById('inspDate');
    const inspectorInput = document.getElementById('inspector');
    const gubunSel = document.getElementById('gubun');
    const contentInput = document.getElementById('content');
    const notesInput = document.getElementById('notes');
    const photoInput = document.getElementById('photoInput');
    const photoThumbs = document.getElementById('photoThumbs');
    const photoCount = document.getElementById('photoCount');
    const resultPicker = document.getElementById('resultPicker');
    const saveBtn = document.getElementById('saveBtn');

    let selectedResult = null;
    const photoList = [];
    const metricValues = {};

    /* 점검 결과 4분할 버튼 */
    resultPicker.addEventListener('click', ev => {
      const btn = ev.target.closest('.result-opt');
      if (!btn) return;
      selectedResult = btn.dataset.result;
      resultPicker.querySelectorAll('.result-opt').forEach(b => {
        const on = b === btn;
        b.classList.toggle('selected', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      resultPicker.classList.remove('invalid');
    });

    /* 수치 체크 입력 */
    form.querySelectorAll('.metric-input').forEach(input => {
      const key = input.dataset.metric;
      const metric = metrics.find(m => m.key === key);
      const itemEl = input.closest('.metric-item');
      const fb = itemEl.querySelector('.metric-feedback');
      input.addEventListener('input', () => {
        const raw = input.value.trim().replace(',', '.');
        metricValues[key] = raw;
        itemEl.classList.remove('invalid');
        if (raw === '') {
          fb.textContent = '';
          fb.className = 'metric-feedback';
          input.classList.remove('out-range');
          return;
        }
        if (!window.isValidNumberValue(raw)) {
          fb.textContent = '숫자만 입력하세요.';
          fb.className = 'metric-feedback warn';
          input.classList.remove('out-range');
          return;
        }
        if (metric && window.isMetricAbnormal(metric, raw)) {
          fb.textContent = `기준 이탈 · 정상 기준 ${window.facilityRangeText(metric)}`;
          fb.className = 'metric-feedback warn';
          input.classList.add('out-range');
        } else {
          fb.textContent = '기준 범위 정상';
          fb.className = 'metric-feedback ok';
          input.classList.remove('out-range');
        }
      });
    });

    /* 사진 첨부 (최대 3장, 640px JPEG 썸네일로 저장) */
    function renderPhotos() {
      photoCount.textContent = `${photoList.length} / 3장`;
      photoThumbs.innerHTML = photoList.map((src, i) =>
        `<div class="photo-thumb"><img src="${src}" alt="첨부 사진 ${i + 1}"><button type="button" class="photo-remove" data-index="${i}" aria-label="첨부 사진 ${i + 1} 삭제">×</button></div>`
      ).join('');
    }

    photoThumbs.addEventListener('click', ev => {
      const btn = ev.target.closest('.photo-remove');
      if (!btn) return;
      const idx = Number(btn.dataset.index);
      if (!isNaN(idx)) {
        photoList.splice(idx, 1);
        renderPhotos();
      }
    });

    photoInput.addEventListener('change', async () => {
      const files = [...(photoInput.files || [])];
      photoInput.value = '';
      if (!files.length) return;
      const remaining = 3 - photoList.length;
      if (remaining <= 0) {
        toast('사진은 최대 3장까지 첨부할 수 있습니다.');
        return;
      }
      if (files.length > remaining) toast(`사진은 최대 3장까지입니다. ${remaining}장만 첨부했습니다.`);
      for (const f of files.slice(0, remaining)) {
        if (!f.type || !f.type.startsWith('image/')) {
          toast('이미지 파일만 첨부할 수 있습니다.');
          continue;
        }
        try {
          photoList.push(await readAndResizeImage(f));
        } catch (err) {
          toast(err && err.message ? err.message : '사진을 불러오지 못했습니다.');
        }
      }
      renderPhotos();
    });

    /* 입력 시 오류 표시 해제 */
    [dateInput, inspectorInput].forEach(inp => {
      inp.addEventListener('input', () => inp.classList.remove('invalid'));
    });

    /* 저장 */
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      form.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
      form.querySelectorAll('.metric-item.invalid').forEach(el => el.classList.remove('invalid'));

      let firstBad = null;
      const markBad = el => {
        if (!el) return;
        el.classList.add('invalid');
        if (!firstBad) firstBad = el;
      };

      if (!dateInput.value) markBad(dateInput);
      if (!inspectorInput.value.trim()) markBad(inspectorInput);
      if (!selectedResult) markBad(resultPicker);

      const metricsOut = {};
      for (const m of metrics) {
        const raw = (metricValues[m.key] || '').trim();
        if (raw === '') continue;
        if (!window.isValidNumberValue(raw)) {
          markBad(form.querySelector(`.metric-item[data-metric="${m.key}"]`));
        } else {
          metricsOut[m.key] = Number(raw.replace(',', '.'));
        }
      }

      if (firstBad) {
        firstBad.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (firstBad === dateInput) toast('점검일자를 입력해 주세요.');
        else if (firstBad === inspectorInput) { inspectorInput.focus(); toast('점검자를 입력해 주세요.'); }
        else if (firstBad === resultPicker) toast('점검 결과를 선택해 주세요.');
        else toast('수치 항목은 숫자로 입력해 주세요.');
        return;
      }

      const now = new Date();
      const [y, mo, d] = dateInput.value.split('-').map(Number);
      const when = new Date(y, mo - 1, d, now.getHours(), now.getMinutes(), now.getSeconds(), 0);

      const record = {
        id: 'rec_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        equipmentId: equip.id,
        equipmentName: equip.name,
        category: equip.category,
        location: equip.location,
        inspectedDate: dateInput.value,
        inspectedAt: when.toISOString(),
        inspector: inspectorInput.value.trim(),
        gubun: gubunSel.value || '',
        content: contentInput.value.trim(),
        notes: notesInput.value.trim(),
        result: selectedResult,
        metrics: metricsOut,
        photos: photoList.slice(),
      };

      saveBtn.disabled = true;
      saveBtn.textContent = '저장 중…';
      try {
        const saved = await store.add(record);
        records.push(saved || record);
        saveLastInspector(record.inspector);
        flash = {
          result: record.result,
          message: `점검 결과가 저장되었습니다. — ${resultLabel(record.result)} · ${record.inspectedDate} · ${record.inspector}`,
        };
        renderEquipment(equip);
        window.scrollTo({ top: 0, behavior: 'auto' });
        toast('점검 결과가 저장되었습니다.');
      } catch (err) {
        saveBtn.disabled = false;
        saveBtn.textContent = '점검 결과 저장';
        toast('저장 실패: ' + (err && err.message ? err.message : '오류'));
      }
    });
  }

  /* ----------------------------- 없는 설비 ----------------------------- */
  function renderNotFound(rawId) {
    renderChrome('', '알 수 없는 설비');
    const links = EQUIPMENTS.map(e =>
      `<a class="btn btn-outline btn-sm" href="?id=${encodeURIComponent(e.id)}">${escapeHtml(e.name)} <span class="btn-code">${escapeHtml(e.id)}</span></a>`
    ).join('');
    els.main.innerHTML = `
      <section class="card notfound">
        <h1 class="card-title">등록되지 않은 설비 코드입니다</h1>
        <p class="notfound-code">요청 코드: <b>${escapeHtml(rawId)}</b></p>
        <p class="card-sub">아래 설비 중 하나를 선택하거나 설비 목록으로 이동해 주세요.</p>
        <div class="notfound-links">${links}</div>
        <a class="btn btn-primary" href="?mode=dashboard">설비 목록으로 이동</a>
      </section>`;
  }

  /* ------------------------------ 라우팅 ------------------------------ */
  function route() {
    const params = new URLSearchParams(window.location.search);
    const id = (params.get('id') || '').trim();
    if (id) {
      const equip = equipmentById(id.toUpperCase());
      if (equip) renderEquipment(equip);
      else renderNotFound(id);
      return;
    }
    const mode = (params.get('mode') || '').trim().toLowerCase();
    if (mode === 'history') renderHistory();
    else if (mode === 'qr') renderQr();
    else renderDashboard(); // ?mode=dashboard 또는 파라미터 없는 루트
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
