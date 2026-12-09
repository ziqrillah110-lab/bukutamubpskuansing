/**
 * Utilitas UI bersama: proteksi XSS, toast notifikasi, navigasi seluler,
 * waktu Asia/Jakarta, hidrasi slot logo kanan atas & footer kontak.
 */
(function (global) {
  'use strict';

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function refreshIcons() {
    if (global.lucide && typeof global.lucide.createIcons === 'function') {
      global.lucide.createIcons();
    }
  }

  function showToast(message, type) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'fixed top-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100%-2.5rem)]';
      document.body.appendChild(container);
    }

    const colorClass = type === 'success'
      ? 'border-l-4 border-success bg-success-container text-on-success-container'
      : type === 'error'
        ? 'border-l-4 border-error bg-error-container text-on-error-container'
        : 'border-l-4 border-primary bg-surface text-on-surface border border-outline-variant';

    const icon = type === 'success' ? 'check-circle-2' : type === 'error' ? 'alert-circle' : 'info';
    const toast = document.createElement('div');
    toast.className = 'rounded-lg px-4 py-3 shadow-lg flex items-start gap-2.5 text-body-md ' + colorClass;
    toast.innerHTML =
      '<i data-lucide="' + icon + '" class="w-4 h-4 shrink-0 mt-0.5"></i>' +
      '<span class="flex-1"></span>' +
      '<button type="button" aria-label="Tutup" class="opacity-70 hover:opacity-100 font-bold">&times;</button>';
    toast.querySelector('span').textContent = message;
    toast.querySelector('button').addEventListener('click', function () { toast.remove(); });
    container.appendChild(toast);
    refreshIcons();
    setTimeout(function () { if (toast.parentNode) toast.remove(); }, 5000);
  }

  function getJakartaNowParts() {
    const now = new Date();
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    const parts = {};
    fmt.formatToParts(now).forEach(function (p) { parts[p.type] = p.value; });
    const monthsId = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const hh = parts.hour === '24' ? '00' : parts.hour;
    const mNum = Number(parts.month);
    return {
      tanggal: parts.day + '-' + parts.month + '-' + parts.year,
      tanggalLong: parts.day + ' ' + monthsId[mNum] + ' ' + parts.year,
      waktu: hh + ':' + parts.minute,
      waktuFull: hh + ':' + parts.minute + ':' + parts.second + ' WIB',
      isoDate: parts.year + '-' + parts.month + '-' + parts.day,
      displayFull: parts.day + ' ' + monthsId[mNum] + ' ' + parts.year + ', ' + hh + ':' + parts.minute + ' WIB'
    };
  }

  function initMobileMenu() {
    const menuBtn = document.getElementById('mobile-menu-btn');
    const mobileDrawer = document.getElementById('mobile-nav-drawer');
    if (menuBtn && mobileDrawer) {
      menuBtn.addEventListener('click', function () {
        const isHidden = mobileDrawer.classList.toggle('hidden');
        menuBtn.setAttribute('aria-expanded', String(!isHidden));
      });
    }
  }

  function renderHeaderLogos(logos, fileMap) {
    const container = document.getElementById('header-logo-bar');
    if (!container || !Array.isArray(logos) || logos.length === 0) return;

    const valid = logos.filter(function (l) { return fileMap[l['File ID']]; });
    if (valid.length === 0) return;

    container.innerHTML = valid.map(function (l) {
      const h = Math.max(24, Math.min(64, Number(l.TinggiPx) || 40));
      return '<div class="flex items-center gap-2 px-2 py-1 rounded-md bg-surface" title="' + escapeHtml(l.Label) + '">' +
        '<img src="' + escapeHtml(fileMap[l['File ID']]) + '" alt="' + escapeHtml(l.Label) + '" style="height:' + h + 'px; width:auto; object-fit:contain;">' +
      '</div>';
    }).join('');
  }

  function applyWebsiteSettingsToShell(settings) {
    if (!settings || typeof settings !== 'object') return;
    const mapText = {
      'shell-alamat': settings.alamat || '[Alamat Resmi Kantor BPS Kab. Kuantan Singingi]',
      'shell-telepon': settings.telepon || '[Nomor Telepon Resmi]',
      'shell-email': settings.email || '[email@bps.go.id]',
      'shell-footer-note': settings.footerText || '© 2026 Badan Pusat Statistik Kabupaten Kuantan Singingi.',
      'shell-jam-layanan': settings.jamLayanan || 'Senin–Jumat, 08.00–15.30 WIB'
    };
    Object.keys(mapText).forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.textContent = mapText[id];
    });
    if (settings.instagram) {
      const ig = document.getElementById('shell-ig-link');
      if (ig) ig.href = settings.instagram;
    }
    if (settings.youtube) {
      const yt = document.getElementById('shell-yt-link');
      if (yt) yt.href = settings.youtube;
    }
    if (settings.website) {
      const wb = document.getElementById('shell-web-link');
      if (wb) wb.href = settings.website;
    }
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  global.BpsShell = {
    escapeHtml: escapeHtml,
    refreshIcons: refreshIcons,
    showToast: showToast,
    getJakartaNowParts: getJakartaNowParts,
    initMobileMenu: initMobileMenu,
    renderHeaderLogos: renderHeaderLogos,
    applyWebsiteSettingsToShell: applyWebsiteSettingsToShell,
    triggerBlobDownload: triggerBlobDownload
  };
})(window);
