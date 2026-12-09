/**
 * Konfigurasi Publik Frontend (Tanpa rahasia, Spreadsheet ID, atau password).
 * Isi GAS_API_URL dengan URL Web App Google Apps Script (/exec) setelah deployment.
 */
(function (global) {
  'use strict';

  const STORAGE_API_KEY = 'bps_kuansing_gas_api_url';

  function getApiUrl() {
    const params = new URLSearchParams(global.location.search || '');
    const fromQuery = params.get('api');
    if (fromQuery && /^https:\/\/script\.google\.com\//.test(fromQuery)) {
      return fromQuery.split('?')[0];
    }
    const fromStorage = global.localStorage ? global.localStorage.getItem(STORAGE_API_KEY) : '';
    if (fromStorage && /^https:\/\/script\.google\.com\//.test(fromStorage)) {
      return fromStorage.split('?')[0];
    }
    return global.BPS_CONFIG.GAS_API_URL || '';
  }

  function setApiUrl(url) {
    const clean = String(url || '').trim().split('?')[0];
    if (clean && !/^https:\/\/script\.google\.com\//.test(clean)) {
      throw new Error('URL harus berupa URL Google Apps Script Web App (https://script.google.com/...).');
    }
    if (global.localStorage) {
      if (clean) global.localStorage.setItem(STORAGE_API_KEY, clean);
      else global.localStorage.removeItem(STORAGE_API_KEY);
    }
    return clean;
  }

  global.BPS_CONFIG = {
    INSTANSI_NAME: 'BPS KABUPATEN KUANTAN SINGINGI',
    INSTANSI_FULL: 'Badan Pusat Statistik Kabupaten Kuantan Singingi',
    TIMEZONE: 'Asia/Jakarta',
    // Tempel URL Web App (/exec) Google Apps Script Anda di sini:
    GAS_API_URL: 'https://script.google.com/macros/s/AKfycbzl1KJ0Oh0RDcZ1aypMKCMweO4-WiPOWXfqADa_1GWsX_LJs3zV-h4dmgMLnnWUuJs_Lw/exec',
    getApiUrl: getApiUrl,
    setApiUrl: setApiUrl
  };
})(window);
