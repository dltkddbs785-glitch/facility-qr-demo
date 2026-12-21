/**
 * 저장소 어댑터
 *  - LocalStorageStore : 데모 모드 (브라우저 localStorage)
 *  - AppsScriptStore   : 서버 모드 (Google Apps Script 웹앱 + 구글 스프레드시트)
 *
 * 두 어댑터 모두 같은 인터페이스를 가진다:
 *    list()  -> Promise<record[]>
 *    add(record) -> Promise<record>
 *    reset() -> Promise<record[]>
 *
 * js/config.js 의 FACILITY_CONFIG.API_URL 이 채워지면 자동으로 서버 모드로 전환된다.
 */
(function () {
  'use strict';

  const CFG = window.FACILITY_CONFIG || {};

  // localStorage 접근이 막힌 환경(사생활 보호 모드 등)에서는 메모리로 대체
  const memoryFallback = {};
  const safeStorage = {
    get(key) {
      try { return window.localStorage.getItem(key); } catch (e) { return Object.prototype.hasOwnProperty.call(memoryFallback, key) ? memoryFallback[key] : null; }
    },
    set(key, value) {
      try { window.localStorage.setItem(key, value); } catch (e) { memoryFallback[key] = value; }
    },
    remove(key) {
      try { window.localStorage.removeItem(key); } catch (e) { delete memoryFallback[key]; }
    },
  };

  function parseJson(text, fallback) {
    try {
      const v = JSON.parse(text);
      return v === null || v === undefined ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }

  function normalizeRecords(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(r => r && r.equipmentId && r.inspectedAt).map(r => ({
      ...r,
      items: r.items && typeof r.items === 'object' ? r.items : {},
      abnormalItems: Array.isArray(r.abnormalItems) ? r.abnormalItems : [],
      result: r.result === 'abnormal' ? 'abnormal' : 'normal',
      inspector: r.inspector || '',
      notes: r.notes || '',
    }));
  }

  /* ------------------------------------------------------------------ */
  /* 데모 모드: 브라우저 localStorage                                     */
  /* ------------------------------------------------------------------ */
  class LocalStorageStore {
    constructor() {
      this.key = CFG.STORAGE_KEY || 'facility-qr-demo:records:v1';
      this.seedKey = CFG.SEED_KEY || 'facility-qr-demo:seeded:v1';
      this.mode = 'local';
    }

    ensureSeed() {
      if (safeStorage.get(this.seedKey) === '1') return;
      const existing = parseJson(safeStorage.get(this.key), null);
      if (Array.isArray(existing) && existing.length > 0) {
        safeStorage.set(this.seedKey, '1');
        return;
      }
      const seed = typeof window.buildFacilitySeedRecords === 'function' ? window.buildFacilitySeedRecords() : [];
      safeStorage.set(this.key, JSON.stringify(seed));
      safeStorage.set(this.seedKey, '1');
    }

    async list() {
      this.ensureSeed();
      return normalizeRecords(parseJson(safeStorage.get(this.key), []));
    }

    async add(record) {
      const records = await this.list();
      records.push(record);
      safeStorage.set(this.key, JSON.stringify(records));
      return record;
    }

    async reset() {
      safeStorage.remove(this.key);
      safeStorage.remove(this.seedKey);
      this.ensureSeed();
      return this.list();
    }
  }

  /* ------------------------------------------------------------------ */
  /* 서버 모드: Google Apps Script 웹앱                                    */
  /* ------------------------------------------------------------------ */
  class AppsScriptStore {
    constructor(url) {
      this.url = url;
      this.mode = 'server';
    }

    async list() {
      const sep = this.url.indexOf('?') === -1 ? '?' : '&';
      const res = await fetch(this.url + sep + 'action=list', { method: 'GET', cache: 'no-store' });
      if (!res.ok) throw new Error('서버 조회 실패 (' + res.status + ')');
      const json = await res.json();
      if (json && json.ok === false) throw new Error(json.error || '서버 조회 오류');
      return normalizeRecords(json && json.records ? json.records : []);
    }

    async add(record) {
      // text/plain 으로 보내야 CORS 프리플라이트(OPTIONS)를 피할 수 있고,
      // Apps Script 에서는 e.postData.contents 로 그대로 받는다.
      const res = await fetch(this.url, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'add', record }),
      });
      if (!res.ok) throw new Error('서버 저장 실패 (' + res.status + ')');
      const json = await res.json().catch(() => ({}));
      if (json && json.ok === false) throw new Error(json.error || '서버 저장 오류');
      return json && json.record ? json.record : record;
    }

    async reset() {
      throw new Error('서버 저장 모드에서는 초기화를 지원하지 않습니다.');
    }
  }

  const apiUrl = String(CFG.API_URL || '').trim();
  window.FACILITY_STORE_MODE = apiUrl ? 'server' : 'local';
  window.createFacilityStore = function () {
    return apiUrl ? new AppsScriptStore(apiUrl) : new LocalStorageStore();
  };
  window.safeFacilityStorage = safeStorage;
})();
