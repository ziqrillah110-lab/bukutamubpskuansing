/**
 * ============================================================================
 * PORTAL RESMI & BUKU TAMU DIGITAL
 * BADAN PUSAT STATISTIK KABUPATEN KUANTAN SINGINGI
 * Backend Google Apps Script (REST API doGet/doPost + google.script.run)
 * ============================================================================
 */

const CONFIG_DEFAULTS = {
  SPREADSHEET_ID: '11-RjpP5veaN-Ib8nFVRLMAoe0Bn71oIqjIPzAIJoZtU',
  DRIVE_FOLDER_ID: '1hmRJ12l6M_cSWhDcUBweww0Zp3NXi2Lx',
  SPREADSHEET_NAME: 'BUKU TAMU BPS KABUPATEN KUANTAN SINGINGI',
  TIMEZONE: 'Asia/Jakarta',
  SESSION_TTL_SECONDS: 7200, // 2 jam
  MAX_IMAGE_BYTES: 2 * 1024 * 1024, // 2 MB
  MAX_PDF_BYTES: 10 * 1024 * 1024, // 10 MB
  MAX_VIDEO_BYTES: 20 * 1024 * 1024, // 20 MB (MP4/WEBM)
  MAX_SIGNATURE_BYTES: 512 * 1024, // 512 KB PNG tanda tangan
  MIN_SIGNATURE_BYTES: 150,
  SHEETS: {
    GUESTBOOK: 'Data Buku Tamu',
    HERO: 'Hero Slides',
    LOGOS: 'Manajemen Logo',
    NEWS: 'Berita',
    PUBLICATIONS: 'Publikasi',
    GALLERY: 'Galeri',
    PROFILE: 'Profil BPS',
    STATISTICS: 'Data Statistik',
    SERVICES: 'Layanan',
    SETTINGS: 'Pengaturan Website',
    ACTIVITY: 'Aktivitas Admin'
  },
  ALLOWED_GENDERS: ['Laki-laki', 'Perempuan'],
  ALLOWED_PURPOSES: [
    'Konsultasi Statistik',
    'Permintaan Data',
    'Koordinasi',
    'Kunjungan Kerja',
    'Keperluan Administrasi',
    'Lainnya'
  ],
  ALLOWED_STAT_CATEGORIES: [
    'Kependudukan',
    'Sosial',
    'Ekonomi',
    'Pertanian',
    'Pendidikan',
    'Kesehatan',
    'Pemerintahan'
  ],
  ALLOWED_LOGO_TYPES: ['Logo BPS', 'Sensus Ekonomi 2026', 'Logo Program']
};

const SCHEMA_HEADERS = {
  GUESTBOOK: [
    'Nomor',
    'Nomor Registrasi',
    'Tanggal',
    'Jam',
    'Nama Lengkap',
    'Jenis Kelamin',
    'Instansi',
    'Nomor HP',
    'Email',
    'Alamat',
    'Tujuan Kunjungan',
    'Keterangan',
    'Tanda Tangan'
  ],
  HERO: ['ID', 'Judul', 'Subjudul', 'File ID', 'Urutan', 'Aktif', 'UpdatedAt'],
  LOGOS: ['ID', 'Jenis', 'Label', 'File ID', 'TinggiPx', 'Urutan', 'Aktif', 'UpdatedAt'],
  NEWS: ['ID', 'Judul', 'Kategori', 'Tanggal', 'Ringkasan', 'Konten', 'File ID', 'Status', 'UpdatedAt'],
  PUBLICATIONS: ['ID', 'Judul', 'Tahun', 'Kategori', 'Deskripsi', 'Cover File ID', 'PDF File ID', 'Status', 'UpdatedAt'],
  GALLERY: ['ID', 'Judul', 'Keterangan', 'Tanggal Kegiatan', 'File ID', 'Urutan', 'UpdatedAt'],
  PROFILE: ['Kunci', 'Nilai', 'UpdatedAt'],
  STATISTICS: ['ID', 'Kategori', 'Tahun', 'Indikator', 'Nilai', 'Satuan', 'Kelompok', 'Sumber', 'UpdatedAt'],
  SERVICES: ['ID', 'Nama', 'Deskripsi', 'Ikon', 'File ID', 'InfoPelayanan', 'Link', 'Aktif', 'Urutan', 'UpdatedAt'],
  SETTINGS: ['Kunci', 'Nilai', 'UpdatedAt'],
  ACTIVITY: ['Timestamp', 'Username', 'Aksi', 'Modul', 'Detail']
};

/**
 * ============================================================================
 * HTTP ENTRY POINTS (doGet & doPost)
 * ============================================================================
 */

function doGet(e) {
  const params = (e && e.parameter) ? e.parameter : {};
  const action = String(params.action || '').trim();

  if (action) {
    try {
      const result = routeGetAction_(action, params);
      return jsonResponse_(result);
    } catch (err) {
      return jsonResponse_({
        success: false,
        error: err && err.message ? err.message : String(err)
      });
    }
  }

  // Fallback jika URL Web App dibuka langsung di browser tanpa ?action=
  return jsonResponse_({
    success: true,
    service: 'BPS Kabupaten Kuantan Singingi — Backend API',
    status: 'online',
    timezone: CONFIG_DEFAULTS.TIMEZONE,
    note: 'Gunakan parameter ?action=publicPortal atau akses melalui antarmuka website portal.'
  });
}

function doPost(e) {
  try {
    const rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(rawBody);
    const action = String((body && body.action) || '').trim();
    if (!action) {
      throw new Error('Parameter action wajib disertakan.');
    }
    const result = routePostAction_(action, body);
    return jsonResponse_(result);
  } catch (err) {
    return jsonResponse_({
      success: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Wrapper agar fungsi dapat dipanggil baik via HTTP REST (doGet/doPost)
 * maupun google.script.run apabila dihosting di Apps Script.
 */
function apiCall(action, payload) {
  const body = Object.assign({}, payload || {}, { action: action });
  const getActions = ['publicPortal', 'fileData', 'filesBatch', 'adminOverview', 'guestbookList', 'guestbookSignature', 'adminAllContent'];
  if (getActions.indexOf(action) !== -1) {
    return routeGetAction_(action, body);
  }
  return routePostAction_(action, body);
}

function routeGetAction_(action, params) {
  switch (action) {
    case 'health':
      return { success: true, status: 'ok', time: getJakartaNow_().timestamp };
    case 'publicPortal':
      return getPublicPortalData_();
    case 'fileData':
      return getPublicOrAuthorizedFile_(params.fileId, params.token);
    case 'filesBatch':
      return getFilesBatch_(params.ids, params.token);
    case 'adminOverview':
      return getAdminOverview_(params.token, params.year);
    case 'guestbookList':
      return getGuestbookList_(params.token, params);
    case 'guestbookSignature':
      return getGuestbookSignature_(params.token, params.nomor, params.fileId);
    case 'adminAllContent':
      return getAdminAllContent_(params.token);
    default:
      throw new Error('Aksi GET tidak dikenal: ' + action);
  }
}

function routePostAction_(action, body) {
  switch (action) {
    case 'guestbookSubmit':
      return submitGuestbook_(body.data || body);
    case 'adminLogin':
      return loginAdmin(body.username, body.password);
    case 'adminLogout':
      return logoutAdmin(body.token);
    case 'verifySession':
      return verifyAdminSession(body.token);

    // Protected Admin CRUD
    case 'guestbookUpdate':
      return updateGuestbook_(body.token, body.data || body);
    case 'guestbookDelete':
      return deleteGuestbook_(body.token, body.nomor);
    case 'uploadFile':
      return uploadDriveFile_(body.token, body.data || body);
    case 'heroSave':
      return saveHeroSlide_(body.token, body.data || body);
    case 'heroDelete':
      return deleteEntityById_(body.token, CONFIG_DEFAULTS.SHEETS.HERO, body.id, 'Hero Slider', true, 4);
    case 'logoSave':
      return saveLogoItem_(body.token, body.data || body);
    case 'logoDelete':
      return deleteEntityById_(body.token, CONFIG_DEFAULTS.SHEETS.LOGOS, body.id, 'Manajemen Logo', true, 4);
    case 'newsSave':
      return saveNewsItem_(body.token, body.data || body);
    case 'newsDelete':
      return deleteEntityById_(body.token, CONFIG_DEFAULTS.SHEETS.NEWS, body.id, 'Berita', true, 7);
    case 'publicationSave':
      return savePublicationItem_(body.token, body.data || body);
    case 'publicationDelete':
      return deletePublicationItem_(body.token, body.id);
    case 'gallerySave':
      return saveGalleryItem_(body.token, body.data || body);
    case 'galleryDelete':
      return deleteEntityById_(body.token, CONFIG_DEFAULTS.SHEETS.GALLERY, body.id, 'Galeri', true, 5);
    case 'profileSave':
      return saveProfileData_(body.token, body.data || body);
    case 'statSave':
      return saveStatItem_(body.token, body.data || body);
    case 'statBatchSave':
      return saveStatBatch_(body.token, body.items || []);
    case 'statDelete':
      return deleteEntityById_(body.token, CONFIG_DEFAULTS.SHEETS.STATISTICS, body.id, 'Data Statistik', false);
    case 'serviceSave':
      return saveServiceItem_(body.token, body.data || body);
    case 'serviceDelete':
      return deleteEntityById_(body.token, CONFIG_DEFAULTS.SHEETS.SERVICES, body.id, 'Layanan', true, 5);
    case 'settingsSave':
      return saveSettingsData_(body.token, body.data || body);
    default:
      throw new Error('Aksi POST tidak dikenal: ' + action);
  }
}

/**
 * ============================================================================
 * KONFIGURASI AWAL & INISIALISASI DATABASE GOOGLE SHEETS
 * ============================================================================
 */

/**
 * Jalankan satu kali dari Apps Script Editor untuk mengatur Spreadsheet ID,
 * Folder ID Google Drive, dan akun administrator secara aman di PropertiesService.
 */
function setupInitialConfig(spreadsheetId, driveFolderId, adminUsername, adminPassword) {
  const props = PropertiesService.getScriptProperties();
  const ssId = String(spreadsheetId || CONFIG_DEFAULTS.SPREADSHEET_ID || '').trim();
  const folderId = String(driveFolderId || CONFIG_DEFAULTS.DRIVE_FOLDER_ID || '').trim();
  const user = String(adminUsername || '').trim();
  const pass = String(adminPassword || '');

  if (!ssId || ssId.indexOf('ISI_') === 0) {
    throw new Error('Spreadsheet ID tidak valid.');
  }
  if (!folderId || folderId.indexOf('ISI_') === 0) {
    throw new Error('Drive Folder ID tidak valid.');
  }
  if (!user || user.length < 4) {
    throw new Error('Username admin minimal 4 karakter.');
  }
  if (!pass || pass.length < 8) {
    throw new Error('Password admin minimal 8 karakter.');
  }

  const salt = Utilities.getUuid();
  const hash = hashPassword_(pass, salt);

  props.setProperties({
    SPREADSHEET_ID: ssId,
    DRIVE_FOLDER_ID: folderId,
    ADMIN_USERNAME: user,
    ADMIN_SALT: salt,
    ADMIN_PASSWORD_HASH: hash
  }, false);

  setupDatabase();
  return { success: true, message: 'Konfigurasi awal dan seluruh worksheet berhasil disiapkan.' };
}

function setupDatabase() {
  const ss = getSpreadsheet_();
  ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.GUESTBOOK, SCHEMA_HEADERS.GUESTBOOK, true);
  ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.HERO, SCHEMA_HEADERS.HERO, false);
  ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.LOGOS, SCHEMA_HEADERS.LOGOS, false);
  ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.NEWS, SCHEMA_HEADERS.NEWS, false);
  ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.PUBLICATIONS, SCHEMA_HEADERS.PUBLICATIONS, false);
  ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.GALLERY, SCHEMA_HEADERS.GALLERY, false);
  ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.PROFILE, SCHEMA_HEADERS.PROFILE, false);
  ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.STATISTICS, SCHEMA_HEADERS.STATISTICS, false);
  ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.SERVICES, SCHEMA_HEADERS.SERVICES, false);
  ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.SETTINGS, SCHEMA_HEADERS.SETTINGS, false);
  ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.ACTIVITY, SCHEMA_HEADERS.ACTIVITY, false);
  getDriveFolder_();
  return { success: true };
}

function ensureSheetWithHeaders_(ss, sheetName, headers, reuseEmptyFirst) {
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    if (reuseEmptyFirst) {
      const first = ss.getSheets()[0];
      if (first && first.getLastRow() === 0 && ss.getSheets().length === 1) {
        sheet = first;
        sheet.setName(sheetName);
      }
    }
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
  }

  const lastRow = sheet.getLastRow();
  if (lastRow === 0 || (lastRow === 1 && sheetName === CONFIG_DEFAULTS.SHEETS.GUESTBOOK)) {
    const headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange
      .setValues([headers])
      .setBackground('#B95635')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle');
    sheet.setFrozenRows(1);
    sheet.setRowHeight(1, 32);
  } else if (sheetName === CONFIG_DEFAULTS.SHEETS.GUESTBOOK && sheet.getRange(1, headers.length).getValue() !== headers[headers.length - 1]) {
    sheet.getRange(1, headers.length)
      .setValue(headers[headers.length - 1])
      .setBackground('#B95635')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle');
  }
  return sheet;
}

/**
 * ============================================================================
 * AUTENTIKASI ADMINISTRATOR (SERVER-SIDE)
 * ============================================================================
 */

function loginAdmin(username, password) {
  const user = String(username || '').trim();
  const pass = String(password || '');

  if (!user || !pass) {
    return { success: false, message: 'Username dan password wajib diisi.' };
  }

  const cache = CacheService.getScriptCache();
  const lockKey = 'LOGIN_LOCK_' + user.toLowerCase();
  const failKey = 'LOGIN_FAIL_' + user.toLowerCase();

  if (cache.get(lockKey)) {
    return { success: false, message: 'Terlalu banyak percobaan gagal. Tunggu 5 menit.' };
  }

  const props = PropertiesService.getScriptProperties();
  const storedUser = props.getProperty('ADMIN_USERNAME');
  const storedSalt = props.getProperty('ADMIN_SALT');
  const storedHash = props.getProperty('ADMIN_PASSWORD_HASH');

  if (!storedUser || !storedSalt || !storedHash) {
    return {
      success: false,
      message: 'Akun administrator belum dikonfigurasi. Jalankan setupInitialConfig() di Apps Script Editor.'
    };
  }

  const okUser = safeEqual_(user, storedUser);
  const okPass = safeEqual_(hashPassword_(pass, storedSalt), storedHash);

  if (!okUser || !okPass) {
    const fails = Number(cache.get(failKey) || 0) + 1;
    cache.put(failKey, String(fails), 300);
    if (fails >= 5) cache.put(lockKey, '1', 300);
    return { success: false, message: 'Username atau password salah.' };
  }

  cache.remove(failKey);
  cache.remove(lockKey);

  const token = Utilities.getUuid() + '-' + bytesToHex_(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + ':' + Date.now())
  ).slice(0, 24);

  cache.put('ADMIN_SESSION_' + token, JSON.stringify({
    username: storedUser,
    role: 'Administrator',
    issuedAt: new Date().toISOString()
  }), CONFIG_DEFAULTS.SESSION_TTL_SECONDS);

  logAdminActivity_(storedUser, 'Login', 'Autentikasi', 'Administrator masuk ke dashboard');

  return {
    success: true,
    token: token,
    username: storedUser,
    role: 'Administrator',
    expiresIn: CONFIG_DEFAULTS.SESSION_TTL_SECONDS
  };
}

function verifyAdminSession(token) {
  try {
    const session = requireAdmin_(token);
    return { success: true, valid: true, username: session.username, role: session.role };
  } catch (e) {
    return { success: true, valid: false };
  }
}

function logoutAdmin(token) {
  const clean = String(token || '').trim();
  if (clean) {
    const cache = CacheService.getScriptCache();
    const raw = cache.get('ADMIN_SESSION_' + clean);
    if (raw) {
      try {
        const s = JSON.parse(raw);
        logAdminActivity_(s.username, 'Logout', 'Autentikasi', 'Administrator keluar dari dashboard');
      } catch (e) {}
    }
    cache.remove('ADMIN_SESSION_' + clean);
  }
  return { success: true };
}

function requireAdmin_(token) {
  const clean = String(token || '').trim();
  if (!clean) {
    throw new Error('SESI_TIDAK_VALID: Token sesi tidak ditemukan.');
  }
  const cache = CacheService.getScriptCache();
  const raw = cache.get('ADMIN_SESSION_' + clean);
  if (!raw) {
    throw new Error('SESI_TIDAK_VALID: Sesi login telah berakhir. Silakan login kembali.');
  }
  const session = JSON.parse(raw);
  if (session.role !== 'Administrator') {
    throw new Error('OTORISASI_DITOLAK: Peran tidak memiliki akses.');
  }
  cache.put('ADMIN_SESSION_' + clean, raw, CONFIG_DEFAULTS.SESSION_TTL_SECONDS);
  return session;
}

/**
 * ============================================================================
 * BUKU TAMU DIGITAL (PUBLIC SUBMIT + PROTECTED ADMIN CRUD)
 * ============================================================================
 */

function submitGuestbook_(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Data kunjungan tidak valid.');
  }

  const submissionId = sanitizeText_(payload.submissionId || '', 80, false);
  const cache = CacheService.getScriptCache();
  if (submissionId && cache.get('GB_SUB_' + submissionId)) {
    throw new Error('Formulir ini sudah dikirim sebelumnya. Silakan isi kunjungan baru jika diperlukan.');
  }

  const clean = validateGuestbookPayload_(payload);
  const sigBytes = validateSignatureDataUrl_(payload.signatureDataUrl);
  const fpRaw = [clean.namaLengkap.toLowerCase(), clean.nomorHp, clean.tujuanKunjungan].join('|');
  const fpKey = 'GB_FP_' + bytesToHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, fpRaw)).slice(0, 28);
  if (cache.get(fpKey)) {
    throw new Error('Pengiriman terdeteksi ganda dalam waktu singkat. Mohon tunggu beberapa saat.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    if (submissionId && cache.get('GB_SUB_' + submissionId)) {
      throw new Error('Data kunjungan ini sudah tercatat.');
    }

    const ss = getSpreadsheet_();
    const sheet = ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.GUESTBOOK, SCHEMA_HEADERS.GUESTBOOK, true);
    const dt = getJakartaNow_();

    const lastRow = sheet.getLastRow();
    let nextNomor = 1;
    let maxYearSeq = 0;
    const regPrefix = 'BT-' + dt.year + '-';

    if (lastRow > 1) {
      const existing = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
      for (var i = 0; i < existing.length; i++) {
        const n = Number(existing[i][0]);
        if (!isNaN(n) && n >= nextNomor) nextNomor = n + 1;
        const reg = String(existing[i][1] || '');
        if (reg.indexOf(regPrefix) === 0) {
          const seq = Number(reg.slice(regPrefix.length));
          if (!isNaN(seq) && seq > maxYearSeq) maxYearSeq = seq;
        }
      }
    }

    const nextRegNo = regPrefix + pad4_(maxYearSeq + 1);
    const sigBlob = Utilities.newBlob(sigBytes, 'image/png', 'TTD_' + dt.fileStamp + '_' + nextRegNo + '.png');
    const folder = getDriveFolder_();
    const sigFile = folder.createFile(sigBlob);
    try {
      sigFile.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    } catch (e) {}

    const sigUrl = sigFile.getUrl();
    const rowValues = [
      nextNomor,
      nextRegNo,
      dt.tanggal,
      dt.jam,
      preventFormula_(clean.namaLengkap),
      clean.jenisKelamin,
      preventFormula_(clean.instansi),
      preventFormula_(clean.nomorHp),
      preventFormula_(clean.email),
      preventFormula_(clean.alamat || '-'),
      clean.tujuanKunjungan,
      preventFormula_(clean.keterangan),
      sigUrl
    ];

    try {
      const targetRow = lastRow + 1;
      sheet.getRange(targetRow, 2).setNumberFormat('@');
      sheet.getRange(targetRow, 3).setNumberFormat('@');
      sheet.getRange(targetRow, 4).setNumberFormat('@');
      sheet.getRange(targetRow, 8).setNumberFormat('@');
      sheet.getRange(targetRow, 1, 1, rowValues.length).setValues([rowValues]);
      SpreadsheetApp.flush();
    } catch (sheetErr) {
      try { sigFile.setTrashed(true); } catch (cleanupErr) {}
      throw sheetErr;
    }

    if (submissionId) cache.put('GB_SUB_' + submissionId, '1', 600);
    cache.put(fpKey, '1', 25);

    return {
      success: true,
      message: 'Data kunjungan dan tanda tangan Anda berhasil disimpan ke Buku Tamu Digital.',
      receipt: {
        nomor: nextNomor,
        nomorRegistrasi: nextRegNo,
        tanggal: dt.tanggal,
        jam: dt.jam,
        waktuLengkap: dt.tanggalDisplay + ', ' + dt.jam,
        namaLengkap: clean.namaLengkap,
        instansi: clean.instansi,
        tujuanKunjungan: clean.tujuanKunjungan,
        hasSignature: true
      }
    };
  } finally {
    lock.releaseLock();
  }
}

function getGuestbookList_(token, filters) {
  requireAdmin_(token);
  const all = readAllGuestbookRecords_();
  const f = filters || {};
  const q = String(f.search || '').toLowerCase().trim();
  const dateFilter = String(f.tanggal || '').trim(); // YYYY-MM-DD atau DD-MM-YYYY
  const purposeFilter = String(f.tujuan || '').trim();

  const filtered = all.filter(function (item) {
    if (q) {
      const hay = [
        item.nomorRegistrasi, item.namaLengkap, item.instansi,
        item.nomorHp, item.email, item.alamat, item.tujuanKunjungan, item.keterangan
      ].join(' ').toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    if (dateFilter) {
      if (item.isoDate !== dateFilter && item.tanggal !== dateFilter) return false;
    }
    if (purposeFilter && item.tujuanKunjungan !== purposeFilter) return false;
    return true;
  });

  return {
    success: true,
    items: filtered,
    totalAll: all.length
  };
}

function updateGuestbook_(token, payload) {
  const session = requireAdmin_(token);
  const nomor = Number(payload && payload.nomor);
  if (!nomor || isNaN(nomor) || nomor < 1) {
    throw new Error('Nomor kunjungan tidak valid.');
  }

  const clean = validateGuestbookPayload_(payload);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    const ss = getSpreadsheet_();
    const sheet = ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.GUESTBOOK, SCHEMA_HEADERS.GUESTBOOK, true);
    const rowIdx = findRowByFirstCol_(sheet, nomor);
    if (rowIdx === -1) {
      throw new Error('Data kunjungan #' + nomor + ' tidak ditemukan.');
    }

    sheet.getRange(rowIdx, 8).setNumberFormat('@');
    sheet.getRange(rowIdx, 5, 1, 8).setValues([[
      preventFormula_(clean.namaLengkap),
      clean.jenisKelamin,
      preventFormula_(clean.instansi),
      preventFormula_(clean.nomorHp),
      preventFormula_(clean.email),
      preventFormula_(clean.alamat || '-'),
      clean.tujuanKunjungan,
      preventFormula_(clean.keterangan)
    ]]);
    SpreadsheetApp.flush();

    logAdminActivity_(session.username, 'Edit', 'Buku Tamu', 'Memperbarui kunjungan #' + nomor + ' (' + clean.namaLengkap + ')');
    return { success: true, message: 'Data kunjungan #' + nomor + ' berhasil diperbarui.' };
  } finally {
    lock.releaseLock();
  }
}

function deleteGuestbook_(token, nomor) {
  const session = requireAdmin_(token);
  const target = Number(nomor);
  if (!target || isNaN(target) || target < 1) {
    throw new Error('Nomor kunjungan tidak valid.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sheet = ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.GUESTBOOK, SCHEMA_HEADERS.GUESTBOOK, true);
    const rowIdx = findRowByFirstCol_(sheet, target);
    if (rowIdx === -1) {
      throw new Error('Data kunjungan #' + target + ' tidak ditemukan.');
    }
    const nama = stripLeadingQuote_(sheet.getRange(rowIdx, 5).getValue());
    const sigRaw = String(sheet.getRange(rowIdx, 13).getValue() || '');
    const sigFileId = extractDriveFileId_(sigRaw);
    sheet.deleteRow(rowIdx);
    SpreadsheetApp.flush();

    if (sigFileId) {
      try { CacheService.getScriptCache().remove('FILE_B64_' + sigFileId); } catch (e) {}
      try { DriveApp.getFileById(sigFileId).setTrashed(true); } catch (e) {}
    }

    logAdminActivity_(session.username, 'Hapus', 'Buku Tamu', 'Menghapus kunjungan #' + target + ' (' + nama + ')');
    return { success: true, message: 'Data kunjungan #' + target + ' berhasil dihapus.' };
  } finally {
    lock.releaseLock();
  }
}

function validateGuestbookPayload_(p) {
  const namaLengkap = sanitizeText_(p.namaLengkap, 120, false);
  const jenisKelamin = sanitizeText_(p.jenisKelamin, 20, false);
  const instansi = sanitizeText_(p.instansi, 140, false);
  const nomorHp = sanitizeText_(p.nomorHp, 25, false);
  const email = sanitizeText_(p.email, 150, false).toLowerCase();
  const alamat = sanitizeText_(p.alamat, 300, false);
  const tujuanKunjungan = sanitizeText_(p.tujuanKunjungan, 60, false);
  const keterangan = sanitizeText_(p.keterangan, 600, true);

  if (namaLengkap.length < 2) throw new Error('Nama Lengkap wajib diisi (min. 2 karakter).');
  if (CONFIG_DEFAULTS.ALLOWED_GENDERS.indexOf(jenisKelamin) === -1) throw new Error('Jenis Kelamin wajib dipilih.');
  if (instansi.length < 2) throw new Error('Instansi/Organisasi wajib diisi.');
  const digits = nomorHp.replace(/\D/g, '');
  if (!/^[0-9+\-\s()]{8,25}$/.test(nomorHp) || digits.length < 8 || digits.length > 16) {
    throw new Error('Nomor HP/WhatsApp tidak valid (8-16 digit).');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new Error('Alamat Email wajib diisi dengan format yang valid.');
  }
  if (CONFIG_DEFAULTS.ALLOWED_PURPOSES.indexOf(tujuanKunjungan) === -1) {
    throw new Error('Tujuan Kunjungan tidak valid.');
  }
  if (keterangan.length < 3) {
    throw new Error('Keperluan atau Keterangan wajib diisi (min. 3 karakter).');
  }

  return {
    namaLengkap: namaLengkap,
    jenisKelamin: jenisKelamin,
    instansi: instansi,
    nomorHp: nomorHp,
    email: email,
    alamat: alamat || '-',
    tujuanKunjungan: tujuanKunjungan,
    keterangan: keterangan
  };
}

function validateSignatureDataUrl_(dataUrl) {
  const raw = String(dataUrl || '').trim();
  if (!raw) {
    throw new Error('Tanda Tangan Digital wajib diisi sebelum mengirim data.');
  }
  const match = raw.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error('Format tanda tangan harus berupa gambar PNG yang valid.');
  }
  const bytes = Utilities.base64Decode(match[1]);
  if (bytes.length < CONFIG_DEFAULTS.MIN_SIGNATURE_BYTES || bytes.length > CONFIG_DEFAULTS.MAX_SIGNATURE_BYTES) {
    throw new Error('Ukuran tanda tangan tidak valid atau melebihi 512 KB.');
  }
  const b0 = (bytes[0] + 256) % 256;
  const b1 = (bytes[1] + 256) % 256;
  const b2 = (bytes[2] + 256) % 256;
  const b3 = (bytes[3] + 256) % 256;
  if (b0 !== 0x89 || b1 !== 0x50 || b2 !== 0x4E || b3 !== 0x47) {
    throw new Error('File tanda tangan bukan gambar PNG yang sah.');
  }
  return bytes;
}

function getGuestbookSignature_(token, nomorParam, fileIdParam) {
  requireAdmin_(token);
  let targetFileId = extractDriveFileId_(fileIdParam || '');
  if (!targetFileId && nomorParam) {
    const nomor = Number(nomorParam);
    const records = readAllGuestbookRecords_();
    const match = records.find(function (r) { return r.nomor === nomor; });
    if (match) {
      targetFileId = match.tandaTanganFileId || extractDriveFileId_(match.tandaTanganUrl || '');
    }
  }
  if (!targetFileId) {
    throw new Error('Tanda tangan untuk kunjungan ini tidak tersedia.');
  }
  return getPublicOrAuthorizedFile_(targetFileId, token);
}

function readAllGuestbookRecords_() {
  const ss = getSpreadsheet_();
  const sheet = ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.GUESTBOOK, SCHEMA_HEADERS.GUESTBOOK, true);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, SCHEMA_HEADERS.GUESTBOOK.length).getValues();
  const list = [];

  for (var i = 0; i < values.length; i++) {
    const r = values[i];
    const nomor = Number(r[0]);
    const nama = stripLeadingQuote_(r[4]);
    if (!nomor && !nama) continue;

    const dtInfo = normalizeDateValue_(r[2]);
    const jamStr = normalizeTimeValue_(r[3]);

    list.push({
      nomor: nomor || (i + 1),
      nomorRegistrasi: String(r[1] || ('BT-' + (dtInfo.year || 2026) + '-' + pad4_(nomor || i + 1))),
      tanggal: dtInfo.tanggal,
      isoDate: dtInfo.isoDate,
      month: dtInfo.month,
      year: dtInfo.year,
      jam: jamStr,
      namaLengkap: nama,
      jenisKelamin: String(r[5] || ''),
      instansi: stripLeadingQuote_(r[6]),
      nomorHp: stripLeadingQuote_(r[7]),
      email: stripLeadingQuote_(r[8]),
      alamat: stripLeadingQuote_(r[9] || '-'),
      tujuanKunjungan: String(r[10] || ''),
      keterangan: stripLeadingQuote_(r[11] || ''),
      tandaTanganUrl: String(r[12] || '').trim(),
      tandaTanganFileId: extractDriveFileId_(r[12] || ''),
      hasSignature: Boolean(String(r[12] || '').trim())
    });
  }

  list.sort(function (a, b) { return b.nomor - a.nomor; });
  return list;
}

/**
 * ============================================================================
 * DASHBOARD KPI, GRAFIK & OVERVIEW ADMIN
 * ============================================================================
 */

function getAdminOverview_(token, yearParam) {
  requireAdmin_(token);
  const visitors = readAllGuestbookRecords_();
  const news = readSheetObjects_(CONFIG_DEFAULTS.SHEETS.NEWS, SCHEMA_HEADERS.NEWS);
  const pubs = readSheetObjects_(CONFIG_DEFAULTS.SHEETS.PUBLICATIONS, SCHEMA_HEADERS.PUBLICATIONS);
  const slides = readSheetObjects_(CONFIG_DEFAULTS.SHEETS.HERO, SCHEMA_HEADERS.HERO);
  const logos = readSheetObjects_(CONFIG_DEFAULTS.SHEETS.LOGOS, SCHEMA_HEADERS.LOGOS);
  const activities = readActivityLogs_();

  const dtNow = getJakartaNow_();
  const selectedYear = Number(yearParam) || dtNow.year;

  let todayCount = 0;
  let monthCount = 0;
  const monthlyCounts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

  // 7 hari terakhir
  const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const dailyStats = [];
  const dailyMap = {};
  const nowMs = Date.now();
  for (var d = 6; d >= 0; d--) {
    const dObj = new Date(nowMs - d * 86400000);
    const iso = Utilities.formatDate(dObj, CONFIG_DEFAULTS.TIMEZONE, 'yyyy-MM-dd');
    const dow = Number(Utilities.formatDate(dObj, CONFIG_DEFAULTS.TIMEZONE, 'u')) % 7;
    const entry = { isoDate: iso, label: dayNames[dow], fullDate: Utilities.formatDate(dObj, CONFIG_DEFAULTS.TIMEZONE, 'dd-MM-yyyy'), count: 0 };
    dailyStats.push(entry);
    dailyMap[iso] = entry;
  }

  for (var i = 0; i < visitors.length; i++) {
    const v = visitors[i];
    if (v.isoDate === dtNow.isoDate) todayCount++;
    if (v.year === dtNow.year && v.month === dtNow.month) monthCount++;
    if (v.year === selectedYear && v.month >= 1 && v.month <= 12) {
      monthlyCounts[v.month - 1]++;
    }
    if (dailyMap[v.isoDate]) {
      dailyMap[v.isoDate].count++;
    }
  }

  const publishedNewsCount = news.filter(function (n) { return n.Status === 'Terbit'; }).length;
  const publishedPubsCount = pubs.filter(function (p) { return p.Status === 'Terbit'; }).length;
  const activeSlidesCount = slides.filter(function (s) { return String(s.Aktif) === 'true' || s.Aktif === true; }).length;
  const activeLogosCount = logos.filter(function (l) { return String(l.Aktif) === 'true' || l.Aktif === true; }).length;

  return {
    success: true,
    kpi: {
      todayVisitors: todayCount,
      monthVisitors: monthCount,
      totalVisitors: visitors.length,
      totalNews: news.length,
      publishedNews: publishedNewsCount,
      totalPublications: pubs.length,
      publishedPublications: publishedPubsCount
    },
    dailyStats: dailyStats,
    monthlyCounts: monthlyCounts,
    selectedYear: selectedYear,
    recentVisitors: visitors.slice(0, 8),
    activities: activities.slice(0, 10),
    websiteSummary: {
      activeSlides: activeSlidesCount,
      totalSlides: slides.length,
      activeLogos: activeLogosCount,
      totalLogos: logos.length,
      guestbookStatus: 'Online'
    }
  };
}

/**
 * ============================================================================
 * PENYIMPANAN FILE GOOGLE DRIVE (GAMBAR & PDF)
 * ============================================================================
 */

function uploadDriveFile_(token, payload) {
  const session = requireAdmin_(token);
  const dataUrl = String((payload && payload.dataUrl) || '').trim();
  const rawName = sanitizeText_((payload && payload.fileName) || 'file', 80, false);
  const kind = String((payload && payload.kind) || 'image').toLowerCase(); // 'image' atau 'pdf'

  if (!dataUrl) throw new Error('Data file tidak boleh kosong.');

  const match = dataUrl.match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw new Error('Format file Base64 tidak valid.');

  const mimeDeclared = match[1].toLowerCase();
  const base64Body = match[2];
  const bytes = Utilities.base64Decode(base64Body);

  if (kind === 'pdf') {
    if (mimeDeclared !== 'application/pdf') throw new Error('File harus berformat PDF.');
    if (bytes.length < 100 || bytes.length > CONFIG_DEFAULTS.MAX_PDF_BYTES) {
      throw new Error('Ukuran PDF harus antara 100 byte hingga 10 MB.');
    }
    // PDF magic bytes: %PDF
    const b0 = (bytes[0] + 256) % 256, b1 = (bytes[1] + 256) % 256, b2 = (bytes[2] + 256) % 256, b3 = (bytes[3] + 256) % 256;
    if (b0 !== 0x25 || b1 !== 0x50 || b2 !== 0x44 || b3 !== 0x46) {
      throw new Error('Header file bukan PDF yang sah.');
    }
  } else if (kind === 'video') {
    if (['video/mp4', 'video/webm'].indexOf(mimeDeclared) === -1) {
      throw new Error('Format video harus MP4 atau WEBM.');
    }
    if (bytes.length < 100 || bytes.length > CONFIG_DEFAULTS.MAX_VIDEO_BYTES) {
      throw new Error('Ukuran video harus antara 100 byte hingga 20 MB.');
    }
  } else {
    if (['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'].indexOf(mimeDeclared) === -1) {
      throw new Error('Format gambar harus PNG, JPG/JPEG, WEBP, atau SVG.');
    }
    if (bytes.length < 50 || bytes.length > CONFIG_DEFAULTS.MAX_IMAGE_BYTES) {
      throw new Error('Ukuran gambar maksimal 2 MB.');
    }
    if (mimeDeclared !== 'image/svg+xml') {
      const b0 = (bytes[0] + 256) % 256, b1 = (bytes[1] + 256) % 256, b2 = (bytes[2] + 256) % 256, b3 = (bytes[3] + 256) % 256;
      const isPng = (b0 === 0x89 && b1 === 0x50 && b2 === 0x4E && b3 === 0x47);
      const isJpg = (b0 === 0xFF && b1 === 0xD8 && b2 === 0xFF);
      const isWebp = (b0 === 0x52 && b1 === 0x49 && b2 === 0x46 && b3 === 0x46);
      if (!isPng && !isJpg && !isWebp) {
        throw new Error('Isi file bukan gambar PNG/JPEG/WEBP yang sah.');
      }
    }
  }

  const safeName = rawName.replace(/[^a-zA-Z0-9._-]+/g, '_');
  const stamp = getJakartaNow_().fileStamp;
  const folder = getDriveFolder_();
  const file = folder.createFile(Utilities.newBlob(bytes, mimeDeclared, 'BPS_' + stamp + '_' + safeName));

  try {
    file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  } catch (e) {}

  logAdminActivity_(session.username, 'Upload', 'Media Drive', 'Mengunggah ' + file.getName());

  return {
    success: true,
    fileId: file.getId(),
    fileName: file.getName(),
    mimeType: mimeDeclared,
    byteSize: bytes.length
  };
}

function getPublicOrAuthorizedFile_(fileId, token) {
  const cleanId = extractDriveFileId_(fileId);
  if (!cleanId) throw new Error('File ID tidak valid.');

  const isAdmin = isValidAdminToken_(token);
  if (!isAdmin && !isPublicReferencedFileId_(cleanId)) {
    throw new Error('Akses file ditolak.');
  }

  const cache = CacheService.getScriptCache();
  try {
    const cached = cache.get('FILE_B64_' + cleanId);
    if (cached) return JSON.parse(cached);
  } catch (e) {}

  const file = DriveApp.getFileById(cleanId);
  if (typeof file.isTrashed === 'function' && file.isTrashed()) {
    throw new Error('File telah dihapus.');
  }
  const blob = file.getBlob();
  const mime = String(blob.getContentType() || 'application/octet-stream');
  const dataUrl = 'data:' + mime + ';base64,' + Utilities.base64Encode(blob.getBytes());

  const payload = {
    success: true,
    fileId: cleanId,
    fileName: file.getName(),
    mimeType: mime,
    dataUrl: dataUrl
  };

  if (dataUrl.length <= 90000) {
    try { cache.put('FILE_B64_' + cleanId, JSON.stringify(payload), 1800); } catch (e) {}
  }
  return payload;
}

function getFilesBatch_(idsCsv, token) {
  const rawIds = String(idsCsv || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 20);
  const files = {};
  for (var i = 0; i < rawIds.length; i++) {
    try {
      const f = getPublicOrAuthorizedFile_(rawIds[i], token);
      files[rawIds[i]] = f.dataUrl;
    } catch (e) {
      files[rawIds[i]] = '';
    }
  }
  return { success: true, files: files };
}

function isPublicReferencedFileId_(fileId) {
  const checks = [
    { sheet: CONFIG_DEFAULTS.SHEETS.HERO, headers: SCHEMA_HEADERS.HERO, cols: ['File ID'] },
    { sheet: CONFIG_DEFAULTS.SHEETS.LOGOS, headers: SCHEMA_HEADERS.LOGOS, cols: ['File ID'] },
    { sheet: CONFIG_DEFAULTS.SHEETS.NEWS, headers: SCHEMA_HEADERS.NEWS, cols: ['File ID'] },
    { sheet: CONFIG_DEFAULTS.SHEETS.PUBLICATIONS, headers: SCHEMA_HEADERS.PUBLICATIONS, cols: ['Cover File ID', 'PDF File ID'] },
    { sheet: CONFIG_DEFAULTS.SHEETS.GALLERY, headers: SCHEMA_HEADERS.GALLERY, cols: ['File ID'] },
    { sheet: CONFIG_DEFAULTS.SHEETS.SERVICES, headers: SCHEMA_HEADERS.SERVICES, cols: ['File ID'] }
  ];

  for (var c = 0; c < checks.length; c++) {
    const rows = readSheetObjects_(checks[c].sheet, checks[c].headers);
    for (var r = 0; r < rows.length; r++) {
      for (var k = 0; k < checks[c].cols.length; k++) {
        if (String(rows[r][checks[c].cols[k]] || '').trim() === fileId) return true;
      }
    }
  }

  const prof = readKeyValueSheet_(CONFIG_DEFAULTS.SHEETS.PROFILE);
  if (String(prof.fotoKantorFileId || '').trim() === fileId) return true;
  if (prof.pegawaiJson) {
    try {
      const staff = JSON.parse(prof.pegawaiJson);
      for (var s = 0; s < staff.length; s++) {
        if (String(staff[s].fileId || '').trim() === fileId) return true;
      }
    } catch (e) {}
  }
  return false;
}

/**
 * ============================================================================
 * CMS KONTEN PUBLIK & ADMIN CRUD
 * ============================================================================
 */

function getPublicPortalData_() {
  const settings = readKeyValueSheet_(CONFIG_DEFAULTS.SHEETS.SETTINGS);
  const profile = readKeyValueSheet_(CONFIG_DEFAULTS.SHEETS.PROFILE);

  const heroSlides = readSheetObjects_(CONFIG_DEFAULTS.SHEETS.HERO, SCHEMA_HEADERS.HERO)
    .filter(function (s) { return String(s.Aktif) === 'true' || s.Aktif === true; })
    .sort(sortByUrutanAsc_);

  const logos = readSheetObjects_(CONFIG_DEFAULTS.SHEETS.LOGOS, SCHEMA_HEADERS.LOGOS)
    .filter(function (l) { return String(l.Aktif) === 'true' || l.Aktif === true; })
    .sort(sortByUrutanAsc_);

  const news = readSheetObjects_(CONFIG_DEFAULTS.SHEETS.NEWS, SCHEMA_HEADERS.NEWS)
    .filter(function (n) { return n.Status === 'Terbit'; })
    .sort(function (a, b) { return String(b.Tanggal).localeCompare(String(a.Tanggal)) || Number(b.ID) - Number(a.ID); });

  const publications = readSheetObjects_(CONFIG_DEFAULTS.SHEETS.PUBLICATIONS, SCHEMA_HEADERS.PUBLICATIONS)
    .filter(function (p) { return p.Status === 'Terbit'; })
    .sort(function (a, b) { return Number(b.Tahun) - Number(a.Tahun) || Number(b.ID) - Number(a.ID); });

  const gallery = readSheetObjects_(CONFIG_DEFAULTS.SHEETS.GALLERY, SCHEMA_HEADERS.GALLERY)
    .sort(sortByUrutanAsc_);

  const statistics = readSheetObjects_(CONFIG_DEFAULTS.SHEETS.STATISTICS, SCHEMA_HEADERS.STATISTICS);

  const services = readSheetObjects_(CONFIG_DEFAULTS.SHEETS.SERVICES, SCHEMA_HEADERS.SERVICES)
    .filter(function (sv) { return String(sv.Aktif) === 'true' || sv.Aktif === true; })
    .sort(sortByUrutanAsc_);

  let pegawaiList = [];
  if (profile.pegawaiJson) {
    try { pegawaiList = JSON.parse(profile.pegawaiJson); } catch (e) {}
  }

  return {
    success: true,
    settings: settings,
    profile: {
      sejarah: profile.sejarah || '',
      visi: profile.visi || '',
      misi: profile.misi || '',
      tugas: profile.tugas || '',
      fungsi: profile.fungsi || '',
      strukturOrganisasi: profile.strukturOrganisasi || '',
      fotoKantorFileId: profile.fotoKantorFileId || '',
      pegawai: pegawaiList
    },
    heroSlides: heroSlides,
    logos: logos,
    news: news,
    publications: publications,
    gallery: gallery,
    statistics: statistics,
    services: services
  };
}

function getAdminAllContent_(token) {
  requireAdmin_(token);
  const profile = readKeyValueSheet_(CONFIG_DEFAULTS.SHEETS.PROFILE);
  let pegawaiList = [];
  if (profile.pegawaiJson) {
    try { pegawaiList = JSON.parse(profile.pegawaiJson); } catch (e) {}
  }

  return {
    success: true,
    settings: readKeyValueSheet_(CONFIG_DEFAULTS.SHEETS.SETTINGS),
    profile: {
      sejarah: profile.sejarah || '',
      visi: profile.visi || '',
      misi: profile.misi || '',
      tugas: profile.tugas || '',
      fungsi: profile.fungsi || '',
      strukturOrganisasi: profile.strukturOrganisasi || '',
      fotoKantorFileId: profile.fotoKantorFileId || '',
      pegawai: pegawaiList
    },
    heroSlides: readSheetObjects_(CONFIG_DEFAULTS.SHEETS.HERO, SCHEMA_HEADERS.HERO).sort(sortByUrutanAsc_),
    logos: readSheetObjects_(CONFIG_DEFAULTS.SHEETS.LOGOS, SCHEMA_HEADERS.LOGOS).sort(sortByUrutanAsc_),
    news: readSheetObjects_(CONFIG_DEFAULTS.SHEETS.NEWS, SCHEMA_HEADERS.NEWS).sort(function (a, b) { return Number(b.ID) - Number(a.ID); }),
    publications: readSheetObjects_(CONFIG_DEFAULTS.SHEETS.PUBLICATIONS, SCHEMA_HEADERS.PUBLICATIONS).sort(function (a, b) { return Number(b.ID) - Number(a.ID); }),
    gallery: readSheetObjects_(CONFIG_DEFAULTS.SHEETS.GALLERY, SCHEMA_HEADERS.GALLERY).sort(sortByUrutanAsc_),
    statistics: readSheetObjects_(CONFIG_DEFAULTS.SHEETS.STATISTICS, SCHEMA_HEADERS.STATISTICS),
    services: readSheetObjects_(CONFIG_DEFAULTS.SHEETS.SERVICES, SCHEMA_HEADERS.SERVICES).sort(sortByUrutanAsc_)
  };
}

function saveHeroSlide_(token, d) {
  const session = requireAdmin_(token);
  const judul = sanitizeText_(d.judul, 140, false);
  const subjudul = sanitizeText_(d.subjudul, 240, false);
  const fileId = extractDriveFileId_(d.fileId);
  const urutan = Math.max(1, Math.floor(Number(d.urutan) || 1));
  const aktif = d.aktif === false || String(d.aktif) === 'false' ? 'false' : 'true';
  if (judul.length < 2) throw new Error('Judul slide wajib diisi.');
  if (!fileId) throw new Error('Foto slide wajib diunggah.');

  const id = upsertSheetRow_(CONFIG_DEFAULTS.SHEETS.HERO, SCHEMA_HEADERS.HERO, d.id, function (newId) {
    return [newId, preventFormula_(judul), preventFormula_(subjudul), fileId, urutan, aktif, getJakartaNow_().timestamp];
  });
  logAdminActivity_(session.username, d.id ? 'Edit' : 'Tambah', 'Hero Slider', judul);
  return { success: true, id: id, message: 'Slide hero berhasil disimpan.' };
}

function saveLogoItem_(token, d) {
  const session = requireAdmin_(token);
  const jenis = sanitizeText_(d.jenis, 60, false);
  const label = sanitizeText_(d.label, 80, false);
  const fileId = extractDriveFileId_(d.fileId);
  const tinggiPx = Math.max(24, Math.min(80, Math.floor(Number(d.tinggiPx) || 40)));
  const urutan = Math.max(1, Math.floor(Number(d.urutan) || 1));
  const aktif = d.aktif === false || String(d.aktif) === 'false' ? 'false' : 'true';
  if (CONFIG_DEFAULTS.ALLOWED_LOGO_TYPES.indexOf(jenis) === -1) throw new Error('Jenis logo tidak valid.');
  if (label.length < 2) throw new Error('Label logo wajib diisi.');
  if (!fileId) throw new Error('File logo wajib diunggah.');

  const id = upsertSheetRow_(CONFIG_DEFAULTS.SHEETS.LOGOS, SCHEMA_HEADERS.LOGOS, d.id, function (newId) {
    return [newId, jenis, preventFormula_(label), fileId, tinggiPx, urutan, aktif, getJakartaNow_().timestamp];
  });
  logAdminActivity_(session.username, d.id ? 'Edit' : 'Tambah', 'Manajemen Logo', label);
  return { success: true, id: id, message: 'Logo berhasil disimpan.' };
}

function saveNewsItem_(token, d) {
  const session = requireAdmin_(token);
  const judul = sanitizeText_(d.judul, 180, false);
  const kategori = sanitizeText_(d.kategori || 'Berita Utama', 50, false);
  const tanggal = sanitizeText_(d.tanggal || getJakartaNow_().isoDate, 20, false);
  const ringkasan = sanitizeText_(d.ringkasan, 350, true);
  const konten = sanitizeText_(d.konten, 8000, true);
  const fileId = extractDriveFileId_(d.fileId || '');
  const status = d.status === 'Draft' ? 'Draft' : 'Terbit';
  if (judul.length < 4) throw new Error('Judul berita minimal 4 karakter.');
  if (konten.length < 10) throw new Error('Konten berita minimal 10 karakter.');

  const id = upsertSheetRow_(CONFIG_DEFAULTS.SHEETS.NEWS, SCHEMA_HEADERS.NEWS, d.id, function (newId) {
    return [newId, preventFormula_(judul), kategori, tanggal, preventFormula_(ringkasan || konten.slice(0, 160)), preventFormula_(konten), fileId, status, getJakartaNow_().timestamp];
  });
  logAdminActivity_(session.username, d.id ? 'Edit' : 'Tambah', 'Berita', judul);
  return { success: true, id: id, message: 'Berita berhasil disimpan.' };
}

function savePublicationItem_(token, d) {
  const session = requireAdmin_(token);
  const judul = sanitizeText_(d.judul, 180, false);
  const tahun = Math.floor(Number(d.tahun) || getJakartaNow_().year);
  const kategori = sanitizeText_(d.kategori || 'Umum', 50, false);
  const deskripsi = sanitizeText_(d.deskripsi, 1500, true);
  const coverFileId = extractDriveFileId_(d.coverFileId || '');
  const pdfFileId = extractDriveFileId_(d.pdfFileId || '');
  const status = d.status === 'Draft' ? 'Draft' : 'Terbit';
  if (judul.length < 3) throw new Error('Judul publikasi wajib diisi.');

  const id = upsertSheetRow_(CONFIG_DEFAULTS.SHEETS.PUBLICATIONS, SCHEMA_HEADERS.PUBLICATIONS, d.id, function (newId) {
    return [newId, preventFormula_(judul), tahun, kategori, preventFormula_(deskripsi), coverFileId, pdfFileId, status, getJakartaNow_().timestamp];
  });
  logAdminActivity_(session.username, d.id ? 'Edit' : 'Tambah', 'Publikasi', judul);
  return { success: true, id: id, message: 'Publikasi berhasil disimpan.' };
}

function deletePublicationItem_(token, idVal) {
  const session = requireAdmin_(token);
  const targetId = Number(idVal);
  if (!targetId) throw new Error('ID publikasi tidak valid.');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sheet = ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.PUBLICATIONS, SCHEMA_HEADERS.PUBLICATIONS, false);
    const rowIdx = findRowByFirstCol_(sheet, targetId);
    if (rowIdx === -1) throw new Error('Publikasi tidak ditemukan.');
    const coverId = String(sheet.getRange(rowIdx, 6).getValue() || '');
    const pdfId = String(sheet.getRange(rowIdx, 7).getValue() || '');
    sheet.deleteRow(rowIdx);
    SpreadsheetApp.flush();
    [coverId, pdfId].forEach(function (fid) {
      if (fid) { try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) {} }
    });
    logAdminActivity_(session.username, 'Hapus', 'Publikasi', 'ID #' + targetId);
    return { success: true, message: 'Publikasi berhasil dihapus.' };
  } finally {
    lock.releaseLock();
  }
}

function saveGalleryItem_(token, d) {
  const session = requireAdmin_(token);
  const judul = sanitizeText_(d.judul, 140, false);
  const keterangan = sanitizeText_(d.keterangan, 300, true);
  const tanggalKegiatan = sanitizeText_(d.tanggalKegiatan || getJakartaNow_().isoDate, 20, false);
  const fileId = extractDriveFileId_(d.fileId);
  const urutan = Math.max(1, Math.floor(Number(d.urutan) || 1));
  if (judul.length < 2) throw new Error('Judul foto galeri wajib diisi.');
  if (!fileId) throw new Error('File foto wajib diunggah.');

  const id = upsertSheetRow_(CONFIG_DEFAULTS.SHEETS.GALLERY, SCHEMA_HEADERS.GALLERY, d.id, function (newId) {
    return [newId, preventFormula_(judul), preventFormula_(keterangan || '-'), tanggalKegiatan, fileId, urutan, getJakartaNow_().timestamp];
  });
  logAdminActivity_(session.username, d.id ? 'Edit' : 'Tambah', 'Galeri', judul);
  return { success: true, id: id, message: 'Foto galeri berhasil disimpan.' };
}

function saveProfileData_(token, d) {
  const session = requireAdmin_(token);
  const kv = {
    sejarah: sanitizeText_(d.sejarah, 4000, true),
    visi: sanitizeText_(d.visi, 1000, true),
    misi: sanitizeText_(d.misi, 2000, true),
    tugas: sanitizeText_(d.tugas, 2000, true),
    fungsi: sanitizeText_(d.fungsi, 2000, true),
    strukturOrganisasi: sanitizeText_(d.strukturOrganisasi, 3000, true),
    fotoKantorFileId: extractDriveFileId_(d.fotoKantorFileId || ''),
    pegawaiJson: JSON.stringify(Array.isArray(d.pegawai) ? d.pegawai.map(function (p) {
      return {
        nama: sanitizeText_(p.nama, 100, false),
        jabatan: sanitizeText_(p.jabatan, 120, false),
        fileId: extractDriveFileId_(p.fileId || '')
      };
    }) : [])
  };
  writeKeyValueSheet_(CONFIG_DEFAULTS.SHEETS.PROFILE, kv);
  logAdminActivity_(session.username, 'Simpan', 'Profil BPS', 'Memperbarui profil & struktur instansi');
  return { success: true, message: 'Profil BPS berhasil disimpan.' };
}

function saveStatItem_(token, d) {
  const session = requireAdmin_(token);
  const kategori = sanitizeText_(d.kategori, 40, false);
  const tahun = Math.floor(Number(d.tahun) || getJakartaNow_().year);
  const indikator = sanitizeText_(d.indikator, 140, false);
  const nilai = sanitizeText_(d.nilai, 60, false);
  const satuan = sanitizeText_(d.satuan, 40, false);
  const kelompok = sanitizeText_(d.kelompok || '', 60, false);
  const sumber = sanitizeText_(d.sumber || 'BPS Kabupaten Kuantan Singingi', 120, false);
  if (CONFIG_DEFAULTS.ALLOWED_STAT_CATEGORIES.indexOf(kategori) === -1) throw new Error('Kategori statistik tidak valid.');
  if (indikator.length < 2) throw new Error('Nama indikator wajib diisi.');
  if (!nilai) throw new Error('Nilai indikator wajib diisi.');

  const id = upsertSheetRow_(CONFIG_DEFAULTS.SHEETS.STATISTICS, SCHEMA_HEADERS.STATISTICS, d.id, function (newId) {
    return [newId, kategori, tahun, preventFormula_(indikator), preventFormula_(nilai), preventFormula_(satuan), preventFormula_(kelompok), preventFormula_(sumber), getJakartaNow_().timestamp];
  });
  logAdminActivity_(session.username, d.id ? 'Edit' : 'Tambah', 'Data Statistik', indikator + ' (' + tahun + ')');
  return { success: true, id: id, message: 'Data statistik berhasil disimpan.' };
}

function saveStatBatch_(token, items) {
  const session = requireAdmin_(token);
  if (!Array.isArray(items) || items.length === 0) throw new Error('Daftar data statistik kosong.');
  let count = 0;
  for (var i = 0; i < Math.min(items.length, 100); i++) {
    const d = items[i];
    if (!d || !d.indikator || !d.nilai) continue;
    const kategori = CONFIG_DEFAULTS.ALLOWED_STAT_CATEGORIES.indexOf(d.kategori) !== -1 ? d.kategori : 'Kependudukan';
    const tahun = Math.floor(Number(d.tahun) || getJakartaNow_().year);
    upsertSheetRow_(CONFIG_DEFAULTS.SHEETS.STATISTICS, SCHEMA_HEADERS.STATISTICS, null, function (newId) {
      return [
        newId, kategori, tahun,
        preventFormula_(sanitizeText_(d.indikator, 140, false)),
        preventFormula_(sanitizeText_(d.nilai, 60, false)),
        preventFormula_(sanitizeText_(d.satuan, 40, false)),
        preventFormula_(sanitizeText_(d.kelompok || '', 60, false)),
        preventFormula_(sanitizeText_(d.sumber || 'BPS Kabupaten Kuantan Singingi', 120, false)),
        getJakartaNow_().timestamp
      ];
    });
    count++;
  }
  logAdminActivity_(session.username, 'Impor', 'Data Statistik', count + ' baris indikator');
  return { success: true, count: count, message: count + ' data statistik berhasil diimpor.' };
}

function saveServiceItem_(token, d) {
  const session = requireAdmin_(token);
  const nama = sanitizeText_(d.nama, 120, false);
  const deskripsi = sanitizeText_(d.deskripsi, 400, true);
  const ikon = sanitizeText_(d.ikon || 'headset', 40, false).replace(/[^a-z0-9-]/gi, '');
  const fileId = extractDriveFileId_(d.fileId || '');
  const infoPelayanan = sanitizeText_(d.infoPelayanan, 600, true);
  const link = sanitizeText_(d.link || '', 250, false);
  const aktif = d.aktif === false || String(d.aktif) === 'false' ? 'false' : 'true';
  const urutan = Math.max(1, Math.floor(Number(d.urutan) || 1));
  if (nama.length < 3) throw new Error('Nama layanan wajib diisi.');

  const id = upsertSheetRow_(CONFIG_DEFAULTS.SHEETS.SERVICES, SCHEMA_HEADERS.SERVICES, d.id, function (newId) {
    return [newId, preventFormula_(nama), preventFormula_(deskripsi), ikon || 'headset', fileId, preventFormula_(infoPelayanan), link, aktif, urutan, getJakartaNow_().timestamp];
  });
  logAdminActivity_(session.username, d.id ? 'Edit' : 'Tambah', 'Layanan', nama);
  return { success: true, id: id, message: 'Layanan berhasil disimpan.' };
}

function saveSettingsData_(token, d) {
  const session = requireAdmin_(token);
  const kv = {
    namaInstansi: sanitizeText_(d.namaInstansi, 140, false),
    tagline: sanitizeText_(d.tagline, 200, false),
    alamat: sanitizeText_(d.alamat, 300, false),
    telepon: sanitizeText_(d.telepon, 40, false),
    email: sanitizeText_(d.email, 120, false),
    instagram: sanitizeText_(d.instagram, 200, false),
    youtube: sanitizeText_(d.youtube, 200, false),
    website: sanitizeText_(d.website, 200, false),
    jamLayanan: sanitizeText_(d.jamLayanan, 140, false),
    footerText: sanitizeText_(d.footerText, 240, false),
    heroBadge: sanitizeText_(d.heroBadge, 80, false),
    heroTitle: sanitizeText_(d.heroTitle, 200, false),
    heroSubtitle: sanitizeText_(d.heroSubtitle, 240, false)
  };
  writeKeyValueSheet_(CONFIG_DEFAULTS.SHEETS.SETTINGS, kv);
  logAdminActivity_(session.username, 'Simpan', 'Pengaturan Website', 'Memperbarui konfigurasi website');
  return { success: true, message: 'Pengaturan website berhasil disimpan.' };
}

function deleteEntityById_(token, sheetName, idVal, moduleLabel, trashDriveFile, fileColIndex1) {
  const session = requireAdmin_(token);
  const targetId = Number(idVal);
  if (!targetId || isNaN(targetId)) throw new Error('ID data tidak valid.');

  const headersMap = {};
  headersMap[CONFIG_DEFAULTS.SHEETS.HERO] = SCHEMA_HEADERS.HERO;
  headersMap[CONFIG_DEFAULTS.SHEETS.LOGOS] = SCHEMA_HEADERS.LOGOS;
  headersMap[CONFIG_DEFAULTS.SHEETS.NEWS] = SCHEMA_HEADERS.NEWS;
  headersMap[CONFIG_DEFAULTS.SHEETS.GALLERY] = SCHEMA_HEADERS.GALLERY;
  headersMap[CONFIG_DEFAULTS.SHEETS.STATISTICS] = SCHEMA_HEADERS.STATISTICS;
  headersMap[CONFIG_DEFAULTS.SHEETS.SERVICES] = SCHEMA_HEADERS.SERVICES;

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sheet = ensureSheetWithHeaders_(ss, sheetName, headersMap[sheetName], false);
    const rowIdx = findRowByFirstCol_(sheet, targetId);
    if (rowIdx === -1) throw new Error('Data tidak ditemukan.');
    const fileId = (trashDriveFile && fileColIndex1) ? String(sheet.getRange(rowIdx, fileColIndex1).getValue() || '') : '';
    sheet.deleteRow(rowIdx);
    SpreadsheetApp.flush();

    if (fileId) {
      try { CacheService.getScriptCache().remove('FILE_B64_' + fileId); } catch (e) {}
      try { DriveApp.getFileById(fileId).setTrashed(true); } catch (e) {}
    }

    logAdminActivity_(session.username, 'Hapus', moduleLabel, 'Menghapus ID #' + targetId);
    return { success: true, message: 'Data berhasil dihapus.' };
  } finally {
    lock.releaseLock();
  }
}

/**
 * ============================================================================
 * INTERNAL HELPERS
 * ============================================================================
 */

function upsertSheetRow_(sheetName, headers, existingId, rowBuilderFn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sheet = ensureSheetWithHeaders_(ss, sheetName, headers, false);
    const targetId = Number(existingId);

    if (targetId && !isNaN(targetId)) {
      const rowIdx = findRowByFirstCol_(sheet, targetId);
      if (rowIdx !== -1) {
        const rowData = rowBuilderFn(targetId);
        sheet.getRange(rowIdx, 1, 1, headers.length).setValues([rowData]);
        SpreadsheetApp.flush();
        return targetId;
      }
    }

    const lastRow = sheet.getLastRow();
    let nextId = 1;
    if (lastRow > 1) {
      const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) {
        const v = Number(ids[i][0]);
        if (!isNaN(v) && v >= nextId) nextId = v + 1;
      }
    }
    const newRow = rowBuilderFn(nextId);
    sheet.appendRow(newRow);
    SpreadsheetApp.flush();
    return nextId;
  } finally {
    lock.releaseLock();
  }
}

function readSheetObjects_(sheetName, headers) {
  const ss = getSpreadsheet_();
  const sheet = ensureSheetWithHeaders_(ss, sheetName, headers, false);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  const out = [];
  for (var i = 0; i < values.length; i++) {
    const row = values[i];
    if (row[0] === '' && row[1] === '') continue;
    const obj = {};
    for (var c = 0; c < headers.length; c++) {
      let val = row[c];
      if (val instanceof Date && !isNaN(val.getTime())) {
        val = Utilities.formatDate(val, CONFIG_DEFAULTS.TIMEZONE, 'yyyy-MM-dd');
      } else if (typeof val === 'string') {
        val = stripLeadingQuote_(val);
      }
      obj[headers[c]] = val;
    }
    out.push(obj);
  }
  return out;
}

function readKeyValueSheet_(sheetName) {
  const ss = getSpreadsheet_();
  const sheet = ensureSheetWithHeaders_(ss, sheetName, ['Kunci', 'Nilai', 'UpdatedAt'], false);
  const lastRow = sheet.getLastRow();
  const obj = {};
  if (lastRow <= 1) return obj;
  const rows = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  for (var i = 0; i < rows.length; i++) {
    const k = String(rows[i][0] || '').trim();
    if (k) obj[k] = stripLeadingQuote_(rows[i][1]);
  }
  return obj;
}

function writeKeyValueSheet_(sheetName, kvObj) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sheet = ensureSheetWithHeaders_(ss, sheetName, ['Kunci', 'Nilai', 'UpdatedAt'], false);
    const ts = getJakartaNow_().timestamp;
    const existingRows = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues() : [];
    const map = {};
    for (var i = 0; i < existingRows.length; i++) {
      const k = String(existingRows[i][0] || '').trim();
      if (k) map[k] = existingRows[i][1];
    }
    Object.keys(kvObj).forEach(function (k) {
      map[k] = preventFormula_(kvObj[k]);
    });
    const outRows = Object.keys(map).map(function (k) { return [k, map[k], ts]; });
    if (sheet.getLastRow() > 1) {
      sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).clearContent();
    }
    if (outRows.length > 0) {
      sheet.getRange(2, 1, outRows.length, 3).setValues(outRows);
    }
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function logAdminActivity_(username, aksi, modul, detail) {
  try {
    const ss = getSpreadsheet_();
    const sheet = ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.ACTIVITY, SCHEMA_HEADERS.ACTIVITY, false);
    const ts = getJakartaNow_().timestamp;
    sheet.appendRow([ts, username, aksi, modul, sanitizeText_(detail, 200, false)]);
  } catch (e) {}
}

function readActivityLogs_() {
  const ss = getSpreadsheet_();
  const sheet = ensureSheetWithHeaders_(ss, CONFIG_DEFAULTS.SHEETS.ACTIVITY, SCHEMA_HEADERS.ACTIVITY, false);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const start = Math.max(2, lastRow - 19);
  const rows = sheet.getRange(start, 1, lastRow - start + 1, 5).getValues();
  const out = [];
  for (var i = rows.length - 1; i >= 0; i--) {
    out.push({
      timestamp: normalizeTimeValue_(rows[i][0]) || String(rows[i][0]),
      username: String(rows[i][1] || ''),
      aksi: String(rows[i][2] || ''),
      modul: String(rows[i][3] || ''),
      detail: String(rows[i][4] || '')
    });
  }
  return out;
}

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const id = String(props.getProperty('SPREADSHEET_ID') || CONFIG_DEFAULTS.SPREADSHEET_ID).trim();
  if (!id || id.indexOf('ISI_') === 0) throw new Error('SPREADSHEET_ID belum dikonfigurasi.');
  return SpreadsheetApp.openById(id);
}

function getDriveFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = String(props.getProperty('DRIVE_FOLDER_ID') || CONFIG_DEFAULTS.DRIVE_FOLDER_ID).trim();
  if (!id || id.indexOf('ISI_') === 0) throw new Error('DRIVE_FOLDER_ID belum dikonfigurasi.');
  return DriveApp.getFolderById(id);
}

function isValidAdminToken_(token) {
  if (!token) return false;
  return Boolean(CacheService.getScriptCache().get('ADMIN_SESSION_' + String(token).trim()));
}

function findRowByFirstCol_(sheet, targetNum) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return -1;
  const vals = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < vals.length; i++) {
    if (Number(vals[i][0]) === targetNum) return i + 2;
  }
  return -1;
}

function sortByUrutanAsc_(a, b) {
  return (Number(a.Urutan) || 999) - (Number(b.Urutan) || 999) || (Number(a.ID) || 0) - (Number(b.ID) || 0);
}

function getJakartaNow_() {
  const d = new Date();
  const tz = CONFIG_DEFAULTS.TIMEZONE;
  const monthsId = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const m = Number(Utilities.formatDate(d, tz, 'MM'));
  const day = Utilities.formatDate(d, tz, 'dd');
  const yr = Number(Utilities.formatDate(d, tz, 'yyyy'));
  return {
    tanggal: Utilities.formatDate(d, tz, 'dd-MM-yyyy'),
    tanggalDisplay: day + ' ' + monthsId[m] + ' ' + yr,
    jam: Utilities.formatDate(d, tz, 'HH:mm:ss') + ' WIB',
    timestamp: Utilities.formatDate(d, tz, 'dd-MM-yyyy HH:mm:ss'),
    isoDate: Utilities.formatDate(d, tz, 'yyyy-MM-dd'),
    fileStamp: Utilities.formatDate(d, tz, 'yyyyMMdd_HHmmss'),
    month: m,
    year: yr
  };
}

function normalizeDateValue_(val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    return {
      tanggal: Utilities.formatDate(val, CONFIG_DEFAULTS.TIMEZONE, 'dd-MM-yyyy'),
      isoDate: Utilities.formatDate(val, CONFIG_DEFAULTS.TIMEZONE, 'yyyy-MM-dd'),
      month: Number(Utilities.formatDate(val, CONFIG_DEFAULTS.TIMEZONE, 'MM')),
      year: Number(Utilities.formatDate(val, CONFIG_DEFAULTS.TIMEZONE, 'yyyy'))
    };
  }
  const s = String(val || '').trim();
  const m = s.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (m) {
    return { tanggal: s, isoDate: m[3] + '-' + m[2] + '-' + m[1], month: Number(m[2]), year: Number(m[3]) };
  }
  const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (mIso) {
    return { tanggal: mIso[3] + '-' + mIso[2] + '-' + mIso[1], isoDate: s, month: Number(mIso[2]), year: Number(mIso[1]) };
  }
  return { tanggal: s, isoDate: '', month: 0, year: 0 };
}

function normalizeTimeValue_(val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, CONFIG_DEFAULTS.TIMEZONE, 'HH:mm:ss') + ' WIB';
  }
  return String(val || '').trim();
}

function sanitizeText_(value, maxLen, allowNewlines) {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (allowNewlines) {
    str = str.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/[\x00-\x09\x0B-\x1F\x7F]/g, '');
  } else {
    str = str.replace(/[\x00-\x1F\x7F]/g, ' ').replace(/\s+/g, ' ');
  }
  str = str.trim();
  if (maxLen && str.length > maxLen) str = str.slice(0, maxLen).trim();
  return str;
}

function preventFormula_(text) {
  const s = String(text || '');
  if (s && /^[=+\-@\t\r]/.test(s)) return "'" + s;
  return s;
}

function stripLeadingQuote_(text) {
  const s = String(text || '');
  if (s.length > 1 && s.charAt(0) === "'" && /^[=+\-@\t\r]/.test(s.charAt(1))) return s.slice(1);
  return s;
}

function extractDriveFileId_(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  const m1 = s.match(/\/d\/([a-zA-Z0-9_-]{15,})/);
  if (m1) return m1[1];
  const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
  if (m2) return m2[1];
  if (/^[a-zA-Z0-9_-]{15,}$/.test(s)) return s;
  return '';
}

function pad4_(n) {
  const s = String(n);
  return s.length >= 4 ? s : ('0000' + s).slice(-4);
}

function hashPassword_(pass, salt) {
  return bytesToHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(salt) + ':' + String(pass), Utilities.Charset.UTF_8));
}

function bytesToHex_(bytes) {
  let out = '';
  for (var i = 0; i < bytes.length; i++) {
    const v = (bytes[i] + 256) % 256;
    const h = v.toString(16);
    out += (h.length === 1 ? '0' + h : h);
  }
  return out;
}

function safeEqual_(a, b) {
  const sa = String(a || ''), sb = String(b || '');
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (var i = 0; i < sa.length; i++) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  return diff === 0;
}

/**
 * Jalankan satu kali dari Apps Script Editor (pilih "jalankanSetupAwal" -> Run)
 * untuk mengatur/mengubah akun administrator, lalu hapus fungsi ini setelah berhasil.
 */
function jalankanSetupAwal() {
  return setupInitialConfig(
    CONFIG_DEFAULTS.SPREADSHEET_ID,
    CONFIG_DEFAULTS.DRIVE_FOLDER_ID,
    'bpskuansing',
    'bpskuansing1401'
  );
}
