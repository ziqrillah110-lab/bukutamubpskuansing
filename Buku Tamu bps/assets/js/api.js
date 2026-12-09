/**
 * Lapisan API Client terpadu:
 * - Otomatis memakai google.script.run jika berjalan di dalam Apps Script HtmlService.
 * - Memakai fetch() ke doGet / doPost jika berjalan di hosting web/lokal.
 */
(function (global) {
  'use strict';

  const SESSION_TOKEN_KEY = 'bps_kuansing_admin_token';
  const SESSION_USER_KEY = 'bps_kuansing_admin_user';
  const fileMemoryCache = {};

  function hasGasRuntime() {
    return Boolean(global.google && global.google.script && global.google.script.run);
  }

  function getStorage() {
    return global.localStorage || global.sessionStorage || null;
  }

  function getToken() {
    const st = getStorage();
    return st ? (st.getItem(SESSION_TOKEN_KEY) || '') : '';
  }

  function setSession(token, username) {
    const st = getStorage();
    if (!st) return;
    if (token) {
      st.setItem(SESSION_TOKEN_KEY, token);
      st.setItem(SESSION_USER_KEY, username || 'Administrator');
    } else {
      st.removeItem(SESSION_TOKEN_KEY);
      st.removeItem(SESSION_USER_KEY);
    }
  }

  function getSessionUsername() {
    const st = getStorage();
    return st ? (st.getItem(SESSION_USER_KEY) || 'Administrator') : 'Administrator';
  }

  function callGasRun(action, payload) {
    return new Promise(function (resolve, reject) {
      global.google.script.run
        .withSuccessHandler(function (res) {
          if (res && res.success === false && res.error) {
            reject(new Error(res.error));
          } else {
            resolve(res);
          }
        })
        .withFailureHandler(function (err) {
          reject(new Error(err && err.message ? err.message : String(err || 'Server error')));
        })
        .apiCall(action, payload || {});
    });
  }

  async function callHttpGet(action, params) {
    const baseUrl = global.BPS_CONFIG.getApiUrl();
    if (!baseUrl) {
      throw new Error('BACKEND_UNCONFIGURED: URL API Google Apps Script (/exec) belum diatur.');
    }
    const url = new URL(baseUrl);
    url.searchParams.set('action', action);
    Object.keys(params || {}).forEach(function (k) {
      if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
        url.searchParams.set(k, String(params[k]));
      }
    });
    const resp = await fetch(url.toString(), { method: 'GET', redirect: 'follow' });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const json = await resp.json();
    if (json && json.success === false && (json.error || json.message)) {
      throw new Error(json.error || json.message);
    }
    return json;
  }

  async function callHttpPost(action, body) {
    const baseUrl = global.BPS_CONFIG.getApiUrl();
    if (!baseUrl) {
      throw new Error('BACKEND_UNCONFIGURED: URL API Google Apps Script (/exec) belum diatur.');
    }
    const payload = Object.assign({}, body || {}, { action: action });
    // text/plain menghindari CORS preflight OPTIONS pada Google Apps Script Web App
    const resp = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow'
    });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const json = await resp.json();
    if (json && json.success === false && (json.error || json.message)) {
      throw new Error(json.error || json.message);
    }
    return json;
  }

  async function requestGet(action, params) {
    if (hasGasRuntime()) return callGasRun(action, params);
    return callHttpGet(action, params);
  }

  async function requestPost(action, body) {
    if (hasGasRuntime()) return callGasRun(action, body);
    return callHttpPost(action, body);
  }

  async function getFileDataUrl(fileId) {
    const id = String(fileId || '').trim();
    if (!id) return '';
    if (fileMemoryCache[id]) return fileMemoryCache[id];
    const token = getToken();
    const res = await requestGet('fileData', { fileId: id, token: token });
    if (res && res.dataUrl) {
      fileMemoryCache[id] = res.dataUrl;
      return res.dataUrl;
    }
    return '';
  }

  async function getFilesBatch(fileIds) {
    const cleanIds = Array.from(new Set((fileIds || []).map(function (s) { return String(s || '').trim(); }).filter(Boolean)));
    const missing = cleanIds.filter(function (id) { return !fileMemoryCache[id]; });
    if (missing.length > 0) {
      const res = await requestGet('filesBatch', { ids: missing.join(','), token: getToken() });
      const map = (res && res.files) ? res.files : {};
      Object.keys(map).forEach(function (k) {
        if (map[k]) fileMemoryCache[k] = map[k];
      });
    }
    const out = {};
    cleanIds.forEach(function (id) {
      out[id] = fileMemoryCache[id] || '';
    });
    return out;
  }

  function compressImageFile(file, maxDim, quality) {
    const limit = maxDim || 1280;
    const q = quality || 0.84;
    return new Promise(function (resolve, reject) {
      if (file.type === 'image/svg+xml') {
        readFileAsDataUrl(file).then(resolve).catch(reject);
        return;
      }
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('Gagal membaca file gambar.')); };
      reader.onload = function (ev) {
        const img = new Image();
        img.onerror = function () { reject(new Error('Format gambar tidak valid.')); };
        img.onload = function () {
          let w = img.width, h = img.height;
          if (w > limit || h > limit) {
            if (w >= h) { h = Math.round((h * limit) / w); w = limit; }
            else { w = Math.round((w * limit) / h); h = limit; }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          const keepPng = file.type === 'image/png';
          if (!keepPng) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
          }
          ctx.drawImage(img, 0, 0, w, h);
          const outMime = keepPng ? 'image/png' : 'image/jpeg';
          let dataUrl = canvas.toDataURL(outMime, q);
          if (keepPng && dataUrl.length > 1400000) {
            ctx.globalCompositeOperation = 'destination-over';
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
            dataUrl = canvas.toDataURL('image/jpeg', q);
          }
          resolve(dataUrl);
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function readFileAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('Gagal membaca file.')); };
      reader.onload = function (ev) { resolve(ev.target.result); };
      reader.readAsDataURL(file);
    });
  }

  global.BpsApi = {
    getToken: getToken,
    setSession: setSession,
    getSessionUsername: getSessionUsername,
    hasGasRuntime: hasGasRuntime,
    isConfigured: function () { return hasGasRuntime() || Boolean(global.BPS_CONFIG.getApiUrl()); },
    getPublicPortal: function () { return requestGet('publicPortal', {}); },
    getFileDataUrl: getFileDataUrl,
    getFilesBatch: getFilesBatch,
    submitGuestbook: function (data) { return requestPost('guestbookSubmit', { data: data }); },
    adminLogin: async function (username, password) {
      const res = await requestPost('adminLogin', { username: username, password: password });
      if (res && res.success && res.token) setSession(res.token, res.username);
      return res;
    },
    adminLogout: async function () {
      const tok = getToken();
      setSession('', '');
      if (tok) {
        try { await requestPost('adminLogout', { token: tok }); } catch (e) {}
      }
    },
    verifySession: function () {
      const tok = getToken();
      if (!tok) return Promise.resolve({ valid: false });
      return requestPost('verifySession', { token: tok });
    },
    getAdminOverview: function (year) { return requestGet('adminOverview', { token: getToken(), year: year || '' }); },
    getGuestbookList: function (filters) { return requestGet('guestbookList', Object.assign({ token: getToken() }, filters || {})); },
    getGuestbookSignature: function (nomor, fileId) { return requestGet('guestbookSignature', { token: getToken(), nomor: nomor || '', fileId: fileId || '' }); },
    getAdminAllContent: function () { return requestGet('adminAllContent', { token: getToken() }); },
    postAdmin: function (action, payload) {
      return requestPost(action, Object.assign({ token: getToken() }, payload || {}));
    },
    uploadImageFile: async function (file, maxDim) {
      const dataUrl = await compressImageFile(file, maxDim || 1280, 0.84);
      return requestPost('uploadFile', { token: getToken(), data: { dataUrl: dataUrl, fileName: file.name, kind: 'image' } });
    },
    uploadPdfFile: async function (file) {
      if (file.size > 10 * 1024 * 1024) throw new Error('Ukuran file PDF maksimal 10 MB.');
      const dataUrl = await readFileAsDataUrl(file);
      return requestPost('uploadFile', { token: getToken(), data: { dataUrl: dataUrl, fileName: file.name, kind: 'pdf' } });
    },
    uploadVideoFile: async function (file) {
      if (file.size > 20 * 1024 * 1024) throw new Error('Ukuran file video maksimal 20 MB.');
      let dataUrl = await readFileAsDataUrl(file);
      const targetMime = /\.webm$/i.test(file.name || '') ? 'video/webm' : 'video/mp4';
      if (/^data:(?:application\/octet-stream|);base64,/i.test(dataUrl)) {
        dataUrl = dataUrl.replace(/^data:[^;]*;base64,/i, 'data:' + targetMime + ';base64,');
      }
      return requestPost('uploadFile', { token: getToken(), data: { dataUrl: dataUrl, fileName: file.name, kind: 'video' } });
    },
    compressImageFile: compressImageFile,
    readFileAsDataUrl: readFileAsDataUrl
  };
})(window);
