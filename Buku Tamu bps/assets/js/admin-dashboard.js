/**
 * Controller Dashboard Admin (/admin) — BPS Kabupaten Kuantan Singingi
 * Autentikasi sesi, KPI & Chart.js, Manajemen Buku Tamu (+ TTD, Excel/PDF/Print),
 * dan CMS lengkap (Hero Slider, Logo, Berita, Publikasi, Galeri, Profil, Statistik, Layanan, Pengaturan).
 */
(function () {
  'use strict';

  const { escapeHtml, refreshIcons, showToast, triggerBlobDownload } = window.BpsShell;
  const Api = window.BpsApi;
  const Cfg = window.BPS_CONFIG;

  const TAB_TITLES = {
    'dashboard': 'Dashboard Utama Admin',
    'buku-tamu': 'Manajemen Data Buku Tamu',
    'hero-slider': 'Manajemen Hero Slider',
    'manajemen-logo': 'Manajemen Logo Header',
    'berita': 'Manajemen Berita & Kegiatan',
    'publikasi': 'Manajemen Publikasi',
    'galeri': 'Manajemen Galeri Foto',
    'profil': 'Manajemen Profil BPS',
    'statistik': 'Manajemen Data Statistik',
    'layanan': 'Manajemen Layanan Publik',
    'pengaturan': 'Pengaturan Website & Kontak'
  };

  const state = {
    overview: null,
    guestbookAll: [],
    guestbookFiltered: [],
    gbPage: 1,
    gbPerPage: 10,
    content: {
      settings: {},
      profile: {},
      heroSlides: [],
      logos: [],
      news: [],
      publications: [],
      gallery: [],
      statistics: [],
      services: []
    },
    fileUrls: {},
    staffRows: [],
    charts: { daily: null, monthly: null },
    pendingDelete: null
  };

  function $(id) {
    return document.getElementById(id);
  }

  function formatDateIsoForInput(val) {
    const s = String(val || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const m = s.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (m) return m[3] + '-' + m[2] + '-' + m[1];
    return '';
  }

  function openModal(id) {
    $(id)?.classList.remove('hidden');
    refreshIcons();
  }

  function closeModal(id) {
    $(id)?.classList.add('hidden');
  }

  function openConfirmDelete(message, onConfirm) {
    state.pendingDelete = onConfirm;
    const txt = $('confirm-delete-text');
    if (txt) txt.textContent = message || 'Apakah Anda yakin ingin menghapus data ini?';
    openModal('confirm-delete-modal');
  }

  async function resolveFilesBatch(ids) {
    const clean = Array.from(new Set((ids || []).filter(Boolean)));
    if (!clean.length) return {};
    try {
      const batch = await Api.getFilesBatch(clean);
      Object.assign(state.fileUrls, batch || {});
    } catch (e) {}
    return state.fileUrls;
  }

  function switchTab(tabName) {
    const targetId = 'tab-' + tabName;
    document.querySelectorAll('.admin-tab').forEach(function (sec) {
      sec.classList.toggle('hidden', sec.id !== targetId);
    });

    document.querySelectorAll('.admin-nav-btn').forEach(function (btn) {
      const active = btn.getAttribute('data-tab') === tabName;
      btn.className = active
        ? 'admin-nav-btn flex items-center gap-3 px-3.5 py-2.5 rounded-md bg-surface-container-low text-on-primary-container font-label text-label-lg text-left'
        : 'admin-nav-btn flex items-center gap-3 px-3.5 py-2.5 rounded-md text-on-surface hover:bg-surface-container font-label text-label-md text-left';
      const icon = btn.querySelector('svg, i');
      if (icon) {
        icon.classList.toggle('text-primary', active);
        icon.classList.toggle('text-on-surface-variant', !active);
      }
    });

    const titleEl = $('admin-page-title');
    if (titleEl) titleEl.textContent = TAB_TITLES[tabName] || 'Dashboard Admin';

    // Close mobile sidebar drawer if open
    const sidebar = $('admin-sidebar');
    if (sidebar && sidebar.classList.contains('fixed')) {
      sidebar.classList.add('hidden');
      sidebar.classList.remove('fixed', 'inset-y-0', 'left-0', 'flex', 'shadow-xl');
    }

    if (tabName === 'dashboard') {
      requestAnimationFrame(function () {
        if (state.charts.daily) state.charts.daily.resize();
        if (state.charts.monthly) state.charts.monthly.resize();
      });
    }
    refreshIcons();
  }

  /* ==================== LOGIN & SESSION GATE ==================== */

  function showLoginScreen() {
    $('admin-workspace')?.classList.add('hidden');
    $('admin-login-screen')?.classList.remove('hidden');
    const passEl = $('login-password');
    if (passEl) passEl.value = '';
    refreshIcons();
  }

  function showWorkspaceScreen(username) {
    $('admin-login-screen')?.classList.add('hidden');
    $('admin-workspace')?.classList.remove('hidden');
    const userEl = $('admin-user-display');
    if (userEl) userEl.textContent = username || Api.getSessionUsername() || 'Administrator';
    switchTab('dashboard');
  }

  async function loadAllAdminData() {
    try {
      const [overviewRes, gbRes, contentRes] = await Promise.all([
        Api.getAdminOverview(),
        Api.getGuestbookList({}),
        Api.getAdminAllContent()
      ]);

      if (overviewRes && overviewRes.success) {
        state.overview = overviewRes;
        renderOverview(overviewRes);
      }
      if (gbRes && gbRes.success) {
        state.guestbookAll = gbRes.items || [];
        applyGuestbookFilters();
      }
      if (contentRes && contentRes.success) {
        state.content = contentRes;
        const fileIds = [];
        (contentRes.heroSlides || []).forEach(function (x) { if (x['File ID']) fileIds.push(x['File ID']); });
        (contentRes.logos || []).forEach(function (x) { if (x['File ID']) fileIds.push(x['File ID']); });
        (contentRes.news || []).forEach(function (x) { if (x['File ID']) fileIds.push(x['File ID']); });
        (contentRes.publications || []).forEach(function (x) { if (x['Cover File ID']) fileIds.push(x['Cover File ID']); });
        (contentRes.gallery || []).forEach(function (x) { if (x['File ID']) fileIds.push(x['File ID']); });
        if (contentRes.profile && contentRes.profile.fotoKantorFileId) fileIds.push(contentRes.profile.fotoKantorFileId);
        (contentRes.profile && contentRes.profile.pegawai ? contentRes.profile.pegawai : []).forEach(function (p) { if (p.fileId) fileIds.push(p.fileId); });

        await resolveFilesBatch(fileIds);
        renderAllCmsLists();
      }
      refreshIcons();
    } catch (err) {
      const msg = err && err.message ? err.message : 'Gagal memuat data admin.';
      showToast(msg, 'error');
      if (msg.indexOf('SESI_TIDAK_VALID') !== -1 || msg.indexOf('OTORISASI') !== -1) {
        Api.setSession('', '');
        showLoginScreen();
      }
    }
  }

  function renderOverview(ov) {
    const kpi = ov.kpi || {};
    if ($('kpi-today')) $('kpi-today').textContent = String(kpi.todayVisitors || 0);
    if ($('kpi-month')) $('kpi-month').textContent = String(kpi.monthVisitors || 0);
    if ($('kpi-total')) $('kpi-total').textContent = String(kpi.totalVisitors || 0);
    if ($('kpi-news')) $('kpi-news').textContent = String(kpi.totalNews || 0);
    if ($('kpi-news-sub')) $('kpi-news-sub').textContent = (kpi.publishedNews || 0) + ' Terbit';
    if ($('kpi-pubs')) $('kpi-pubs').textContent = String(kpi.totalPublications || 0);
    if ($('kpi-pubs-sub')) $('kpi-pubs-sub').textContent = (kpi.publishedPublications || 0) + ' Terbit';

    const sum = ov.websiteSummary || {};
    if ($('sum-slides')) $('sum-slides').textContent = (sum.activeHeroSlides || 0) + ' Aktif / ' + (sum.totalHeroSlides || 0);
    if ($('sum-logos')) $('sum-logos').textContent = (sum.activeLogos || 0) + ' Aktif / ' + (sum.totalLogos || 0);

    const recentBody = $('dash-recent-visitors');
    if (recentBody) {
      const list = ov.recentVisitors || [];
      recentBody.innerHTML = list.length
        ? list.map(function (v) {
            return '<tr>' +
              '<td class="px-4 py-2.5 font-label text-label-md text-primary tabular-nums">' + escapeHtml(v.nomorRegistrasi) + '</td>' +
              '<td class="px-4 py-2.5 font-medium text-on-surface">' + escapeHtml(v.namaLengkap) + '</td>' +
              '<td class="px-4 py-2.5 text-on-surface-variant">' + escapeHtml(v.instansi) + '</td>' +
              '<td class="px-4 py-2.5"><span class="px-2 py-0.5 rounded-full bg-surface-container-low text-on-primary-container font-label text-label-sm">' + escapeHtml(v.tujuanKunjungan) + '</span></td>' +
              '<td class="px-4 py-2.5 text-on-surface-variant tabular-nums">' + escapeHtml(v.tanggal) + '</td>' +
            '</tr>';
          }).join('')
        : '<tr><td colspan="5" class="px-4 py-6 text-center text-on-surface-variant">Belum ada data kunjungan tercatat.</td></tr>';
    }

    const actList = $('dash-activity-list');
    if (actList) {
      const acts = ov.activities || [];
      actList.innerHTML = acts.length
        ? acts.slice(0, 8).map(function (a) {
            return '<li class="flex items-start justify-between gap-2 pb-2.5 border-b border-outline-variant last:border-b-0">' +
              '<div><p class="font-label text-label-md text-on-surface">' + escapeHtml(a.aksi) + ' • ' + escapeHtml(a.modul) + '</p>' +
              '<p class="text-label-md text-on-surface-variant">' + escapeHtml(a.detail) + '</p></div>' +
              '<span class="font-label text-label-sm text-on-surface-variant shrink-0 tabular-nums">' + escapeHtml(String(a.timestamp || '').split(' ')[0]) + '</span>' +
            '</li>';
          }).join('')
        : '<li class="text-on-surface-variant">Belum ada aktivitas admin tercatat.</li>';
    }

    renderDashboardCharts(ov.dailyStats || [], ov.monthlyCounts || []);
  }

  function renderDashboardCharts(dailyStats, monthlyCounts) {
    if (typeof window.Chart !== 'function') return;

    const dailyCanvas = $('chart-daily-visitors');
    const monthCanvas = $('chart-monthly-visitors');

    if (dailyCanvas) {
      if (state.charts.daily) state.charts.daily.destroy();
      state.charts.daily = new window.Chart(dailyCanvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels: dailyStats.map(function (d) { return d.label; }),
          datasets: [{
            label: 'Pengunjung',
            data: dailyStats.map(function (d) { return d.count; }),
            backgroundColor: '#C7653D',
            borderRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
        }
      });
    }

    if (monthCanvas) {
      if (state.charts.monthly) state.charts.monthly.destroy();
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      state.charts.monthly = new window.Chart(monthCanvas.getContext('2d'), {
        type: 'line',
        data: {
          labels: months,
          datasets: [{
            label: 'Kunjungan Bulanan',
            data: monthlyCounts,
            borderColor: '#B95635',
            backgroundColor: 'rgba(199, 101, 61, 0.16)',
            fill: true,
            tension: 0.35,
            pointBackgroundColor: '#C7653D'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
        }
      });
    }
  }

  /* ==================== TAB 2: MANAJEMEN BUKU TAMU ==================== */

  function applyGuestbookFilters() {
    const q = String($('gb-filter-search')?.value || '').toLowerCase().trim();
    const dt = String($('gb-filter-date')?.value || '').trim();
    const purpose = String($('gb-filter-purpose')?.value || '').trim();

    state.guestbookFiltered = state.guestbookAll.filter(function (item) {
      if (q) {
        const hay = [item.nomorRegistrasi, item.namaLengkap, item.instansi, item.nomorHp, item.email, item.tujuanKunjungan].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      if (dt && item.isoDate !== dt && item.tanggal !== dt) return false;
      if (purpose && item.tujuanKunjungan !== purpose) return false;
      return true;
    });

    state.gbPage = 1;
    renderGuestbookTable();
  }

  function renderGuestbookTable() {
    const items = state.guestbookFiltered;
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / state.gbPerPage));
    if (state.gbPage > totalPages) state.gbPage = totalPages;

    const start = (state.gbPage - 1) * state.gbPerPage;
    const slice = items.slice(start, start + state.gbPerPage);

    if ($('gb-count-badge')) $('gb-count-badge').textContent = String(total);
    if ($('gb-page-info')) $('gb-page-info').textContent = 'Halaman ' + state.gbPage + ' dari ' + totalPages;
    if ($('gb-prev-page')) $('gb-prev-page').disabled = state.gbPage <= 1;
    if ($('gb-next-page')) $('gb-next-page').disabled = state.gbPage >= totalPages;

    const tbody = $('gb-table-body');
    if (!tbody) return;

    tbody.innerHTML = slice.length
      ? slice.map(function (r) {
          const sigBadge = r.hasSignature
            ? '<button type="button" data-gb-action="sig" data-nomor="' + r.nomor + '" class="px-2 py-1 rounded border border-light-terracotta bg-surface-container-low text-on-primary-container hover:bg-primary hover:text-on-primary font-label text-label-sm inline-flex items-center gap-1" title="Lihat Tanda Tangan"><i data-lucide="pen-tool" class="w-3 h-3"></i>TTD</button>'
            : '<span class="px-2 py-1 rounded text-label-sm text-on-surface-variant bg-surface-container">Tanpa TTD</span>';
          return '<tr>' +
            '<td class="px-3 py-2.5 tabular-nums">' + r.nomor + '</td>' +
            '<td class="px-3 py-2.5 font-label text-label-md text-primary tabular-nums">' + escapeHtml(r.nomorRegistrasi) + '</td>' +
            '<td class="px-3 py-2.5 font-medium text-on-surface">' + escapeHtml(r.namaLengkap) + '</td>' +
            '<td class="px-3 py-2.5 text-on-surface-variant">' + escapeHtml(r.instansi) + '</td>' +
            '<td class="px-3 py-2.5 tabular-nums">' + escapeHtml(r.nomorHp) + '</td>' +
            '<td class="px-3 py-2.5">' + escapeHtml(r.tujuanKunjungan) + '</td>' +
            '<td class="px-3 py-2.5 tabular-nums">' + escapeHtml(r.tanggal) + '</td>' +
            '<td class="no-print px-3 py-2.5"><div class="flex flex-wrap items-center gap-1.5">' +
              sigBadge +
              '<button type="button" data-gb-action="detail" data-nomor="' + r.nomor + '" class="px-2 py-1 rounded border border-outline-variant hover:bg-surface-container font-label text-label-sm">Detail</button>' +
              '<button type="button" data-gb-action="edit" data-nomor="' + r.nomor + '" class="px-2 py-1 rounded border border-outline-variant text-primary hover:bg-surface-container-low font-label text-label-sm">Edit</button>' +
              '<button type="button" data-gb-action="delete" data-nomor="' + r.nomor + '" class="px-2 py-1 rounded border border-outline-variant text-error hover:bg-error-container font-label text-label-sm">Hapus</button>' +
            '</div></td>' +
          '</tr>';
        }).join('')
      : '<tr><td colspan="8" class="px-4 py-8 text-center text-on-surface-variant">Tidak ada data pengunjung yang cocok dengan filter.</td></tr>';

    refreshIcons();
  }

  async function openSignatureModal(item) {
    if (!item) return;
    const capEl = $('gb-sig-caption');
    const stageEl = $('gb-sig-stage');
    if (capEl) capEl.textContent = item.namaLengkap + ' (' + item.nomorRegistrasi + ')';
    if (stageEl) stageEl.innerHTML = '<span class="text-on-surface-variant">Memuat tanda tangan dari Google Drive...</span>';
    openModal('gb-signature-modal');

    try {
      const res = await Api.getGuestbookSignature(item.nomor, item.tandaTanganFileId);
      if (!res || !res.dataUrl) throw new Error('File tanda tangan tidak ditemukan.');
      if (stageEl) {
        stageEl.innerHTML = '<img src="' + res.dataUrl + '" alt="Tanda tangan ' + escapeHtml(item.namaLengkap) + '" class="max-h-56 w-auto object-contain mx-auto">';
      }
    } catch (err) {
      if (stageEl) {
        stageEl.innerHTML = '<p class="text-error text-center px-4">' + escapeHtml(err.message || 'Gagal memuat tanda tangan.') + '</p>';
      }
    }
  }

  function openGuestbookDetail(item) {
    const body = $('gb-detail-body');
    if (!body || !item) return;
    const rows = [
      ['Nomor Registrasi', item.nomorRegistrasi],
      ['Tanggal & Jam', item.tanggal + ' ' + item.jam],
      ['Nama Lengkap', item.namaLengkap],
      ['Jenis Kelamin', item.jenisKelamin],
      ['Instansi / Organisasi', item.instansi],
      ['Nomor HP / WhatsApp', item.nomorHp],
      ['Email', item.email],
      ['Alamat', item.alamat || '-'],
      ['Tujuan Kunjungan', item.tujuanKunjungan],
      ['Keperluan / Keterangan', item.keterangan],
      ['Tanda Tangan Digital', item.hasSignature ? 'Tersedia di Google Drive' : 'Belum tersedia']
    ];
    body.innerHTML = rows.map(function (kv) {
      return '<div class="grid grid-cols-3 gap-2 py-1.5 border-b border-outline-variant/60">' +
        '<span class="font-label text-label-md text-on-surface-variant">' + escapeHtml(kv[0]) + '</span>' +
        '<span class="col-span-2 text-on-surface break-words">' + escapeHtml(kv[1]) + '</span>' +
      '</div>';
    }).join('') + (item.hasSignature
      ? '<div class="pt-3 flex justify-end"><button type="button" id="detail-open-sig-btn" class="px-4 py-2 rounded-md bg-primary text-on-primary font-label text-label-md">Lihat Tanda Tangan</button></div>'
      : '');
    openModal('gb-detail-modal');
    $('detail-open-sig-btn')?.addEventListener('click', function () {
      closeModal('gb-detail-modal');
      openSignatureModal(item);
    });
  }

  function openGuestbookEdit(item) {
    if (!item) return;
    $('gb-edit-nomor').value = String(item.nomor);
    if ($('gb-edit-no-lbl')) $('gb-edit-no-lbl').textContent = String(item.nomor);
    $('gb-edit-nama').value = item.namaLengkap || '';
    $('gb-edit-gender').value = item.jenisKelamin || 'Laki-laki';
    $('gb-edit-instansi').value = item.instansi || '';
    $('gb-edit-hp').value = item.nomorHp || '';
    $('gb-edit-email').value = item.email || '';
    $('gb-edit-alamat').value = item.alamat === '-' ? '' : (item.alamat || '');
    $('gb-edit-tujuan').value = item.tujuanKunjungan || 'Konsultasi Statistik';
    $('gb-edit-ket').value = item.keterangan || '';
    openModal('gb-edit-modal');
  }

  function exportGuestbookExcel() {
    const rows = state.guestbookFiltered.map(function (r) {
      return {
        'Nomor': r.nomor,
        'Nomor Registrasi': r.nomorRegistrasi,
        'Tanggal': r.tanggal,
        'Jam': r.jam,
        'Nama Lengkap': r.namaLengkap,
        'Jenis Kelamin': r.jenisKelamin,
        'Instansi': r.instansi,
        'Nomor HP': r.nomorHp,
        'Email': r.email,
        'Alamat': r.alamat,
        'Tujuan Kunjungan': r.tujuanKunjungan,
        'Keterangan': r.keterangan,
        'Status TTD': r.hasSignature ? 'Ada' : 'Tidak Ada'
      };
    });

    if (window.XLSX && window.XLSX.utils) {
      const ws = window.XLSX.utils.json_to_sheet(rows);
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, ws, 'Data Buku Tamu');
      window.XLSX.writeFile(wb, 'Buku_Tamu_BPS_Kuansing.xlsx');
      showToast('Export Excel berhasil diunduh.', 'success');
      return;
    }

    // Fallback CSV jika offline
    const headers = Object.keys(rows[0] || { Nomor: '', Nama: '' });
    const csv = [headers.join(',')].concat(rows.map(function (row) {
      return headers.map(function (h) { return '"' + String(row[h] || '').replace(/"/g, '""') + '"'; }).join(',');
    })).join('\n');
    triggerBlobDownload('Buku_Tamu_BPS_Kuansing.csv', '\uFEFF' + csv, 'text/csv;charset=utf-8;');
    showToast('Export CSV (fallback offline) berhasil diunduh.', 'info');
  }

  function exportGuestbookPdf() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      showToast('Library jsPDF tidak tersedia (perlu koneksi internet untuk CDN).', 'error');
      return;
    }
    const doc = new window.jspdf.jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text('Data Buku Tamu Digital — BPS Kabupaten Kuantan Singingi', 14, 15);
    doc.setFontSize(9);
    doc.text('Total Data: ' + state.guestbookFiltered.length + ' pengunjung', 14, 21);

    const body = state.guestbookFiltered.map(function (r) {
      return [r.nomor, r.nomorRegistrasi, r.tanggal, r.namaLengkap, r.instansi, r.nomorHp, r.tujuanKunjungan, r.hasSignature ? 'Ada' : '-'];
    });
    if (typeof doc.autoTable === 'function') {
      doc.autoTable({
        startY: 26,
        head: [['No', 'No. Registrasi', 'Tanggal', 'Nama Lengkap', 'Instansi', 'Nomor HP', 'Tujuan', 'TTD']],
        body: body,
        headStyles: { fillColor: [199, 101, 61] },
        styles: { fontSize: 8 }
      });
    }
    doc.save('Buku_Tamu_BPS_Kuansing.pdf');
    showToast('Export PDF berhasil diunduh.', 'success');
  }

  /* ==================== TAB 3-11: CMS RENDERERS ==================== */

  function renderAllCmsLists() {
    renderHeroList();
    renderLogoList();
    renderNewsList();
    renderPubList();
    renderGalleryList();
    fillProfileForm();
    renderStatAdminList();
    renderServiceList();
    fillSettingsForm();
  }

  function renderHeroList() {
    const el = $('hero-list');
    if (!el) return;
    const slides = state.content.heroSlides || [];
    el.innerHTML = slides.length
      ? slides.map(function (s) {
          const mediaUrl = state.fileUrls[s['File ID']] || '';
          const active = String(s.Aktif) === 'true' || s.Aktif === true;
          const isVid = mediaUrl.indexOf('data:video/') === 0;
          const previewHtml = mediaUrl
            ? (isVid
                ? '<video src="' + mediaUrl + '" muted controls class="h-32 w-full object-cover bg-black"></video>'
                : '<img src="' + mediaUrl + '" alt="' + escapeHtml(s.Judul) + '" class="h-32 w-full object-cover">')
            : '<div class="h-32 bg-surface-container-low flex items-center justify-center text-label-md text-on-surface-variant">Tanpa Preview</div>';
          return '<div class="rounded-lg border border-outline-variant overflow-hidden bg-surface-container flex flex-col">' +
            previewHtml +
            '<div class="p-3 flex-1 flex flex-col gap-1.5">' +
              '<div class="flex items-center justify-between gap-2"><span class="font-label text-label-sm px-2 py-0.5 rounded-full ' + (active ? 'bg-success-container text-on-success-container' : 'bg-surface-container-high text-on-surface-variant') + '">' + (active ? 'Aktif' : 'Nonaktif') + '</span><span class="font-label text-label-sm text-on-surface-variant">Urutan #' + escapeHtml(s.Urutan) + '</span></div>' +
              '<h3 class="font-title text-title-md text-on-surface line-clamp-1">' + escapeHtml(s.Judul) + '</h3>' +
              '<p class="text-label-md text-on-surface-variant line-clamp-2">' + escapeHtml(s.Subjudul || '') + '</p>' +
              '<div class="pt-2 mt-auto flex gap-2">' +
                '<button type="button" data-edit-hero="' + s.ID + '" class="px-3 py-1 rounded border border-outline-variant text-primary text-label-sm">Edit</button>' +
                '<button type="button" data-del-hero="' + s.ID + '" class="px-3 py-1 rounded border border-outline-variant text-error text-label-sm">Hapus</button>' +
              '</div>' +
            '</div></div>';
        }).join('')
      : '<p class="text-body-md text-on-surface-variant">Belum ada slide hero tersimpan.</p>';
  }

  function renderLogoList() {
    const el = $('logo-list');
    if (!el) return;
    const logos = state.content.logos || [];
    el.innerHTML = logos.length
      ? logos.map(function (l) {
          const img = state.fileUrls[l['File ID']] || '';
          const active = String(l.Aktif) === 'true' || l.Aktif === true;
          return '<div class="rounded-lg border border-outline-variant p-4 bg-surface-container flex flex-col gap-2">' +
            '<div class="h-14 bg-white rounded border border-outline-variant flex items-center justify-center p-2">' +
              (img ? '<img src="' + img + '" alt="' + escapeHtml(l.Label) + '" class="max-h-full w-auto object-contain">' : '<span class="text-label-sm text-on-surface-variant">Logo</span>') +
            '</div>' +
            '<div class="flex items-center justify-between"><span class="font-label text-label-sm text-primary">' + escapeHtml(l.Jenis) + '</span><span class="font-label text-label-sm ' + (active ? 'text-success' : 'text-on-surface-variant') + '">' + (active ? 'Aktif' : 'Nonaktif') + '</span></div>' +
            '<h3 class="font-title text-title-md">' + escapeHtml(l.Label) + '</h3>' +
            '<p class="font-label text-label-sm text-on-surface-variant">Tinggi: ' + escapeHtml(l.TinggiPx || 40) + 'px • Urutan #' + escapeHtml(l.Urutan || 1) + '</p>' +
            '<div class="flex gap-2 pt-1">' +
              '<button type="button" data-edit-logo="' + l.ID + '" class="px-3 py-1 rounded border border-outline-variant text-primary text-label-sm">Edit</button>' +
              '<button type="button" data-del-logo="' + l.ID + '" class="px-3 py-1 rounded border border-outline-variant text-error text-label-sm">Hapus</button>' +
            '</div></div>';
        }).join('')
      : '<p class="text-body-md text-on-surface-variant">Belum ada logo header yang diunggah.</p>';
  }

  function renderNewsList() {
    const el = $('news-list');
    if (!el) return;
    const items = state.content.news || [];
    el.innerHTML = items.length
      ? items.map(function (n) {
          return '<div class="p-4 rounded-lg border border-outline-variant bg-surface-container flex items-start justify-between gap-3">' +
            '<div><span class="font-label text-label-sm text-primary">' + escapeHtml(n.Kategori) + ' • ' + escapeHtml(n.Tanggal) + ' • ' + escapeHtml(n.Status) + '</span>' +
            '<h3 class="font-title text-title-md mt-0.5">' + escapeHtml(n.Judul) + '</h3>' +
            '<p class="text-label-md text-on-surface-variant line-clamp-2 mt-1">' + escapeHtml(n.Ringkasan || n.Konten || '') + '</p></div>' +
            '<div class="flex gap-1.5 shrink-0">' +
              '<button type="button" data-edit-news="' + n.ID + '" class="px-2.5 py-1 rounded border border-outline-variant text-primary text-label-sm">Edit</button>' +
              '<button type="button" data-del-news="' + n.ID + '" class="px-2.5 py-1 rounded border border-outline-variant text-error text-label-sm">Hapus</button>' +
            '</div></div>';
        }).join('')
      : '<p class="text-body-md text-on-surface-variant">Belum ada berita tercatat.</p>';
  }

  function renderPubList() {
    const el = $('pub-list');
    if (!el) return;
    const items = state.content.publications || [];
    el.innerHTML = items.length
      ? items.map(function (p) {
          return '<div class="p-4 rounded-lg border border-outline-variant bg-surface-container flex items-start justify-between gap-3">' +
            '<div><span class="font-label text-label-sm text-primary">' + escapeHtml(p.Tahun) + ' • ' + escapeHtml(p.Kategori) + ' • ' + escapeHtml(p.Status) + '</span>' +
            '<h3 class="font-title text-title-md mt-0.5">' + escapeHtml(p.Judul) + '</h3>' +
            '<p class="text-label-sm text-on-surface-variant mt-1">' + (p['PDF File ID'] ? 'PDF Terlampir' : 'Belum ada PDF') + '</p></div>' +
            '<div class="flex gap-1.5 shrink-0">' +
              '<button type="button" data-edit-pub="' + p.ID + '" class="px-2.5 py-1 rounded border border-outline-variant text-primary text-label-sm">Edit</button>' +
              '<button type="button" data-del-pub="' + p.ID + '" class="px-2.5 py-1 rounded border border-outline-variant text-error text-label-sm">Hapus</button>' +
            '</div></div>';
        }).join('')
      : '<p class="text-body-md text-on-surface-variant">Belum ada publikasi tersimpan.</p>';
  }

  function renderGalleryList() {
    const el = $('gal-list');
    if (!el) return;
    const items = state.content.gallery || [];
    el.innerHTML = items.length
      ? items.map(function (g) {
          const img = state.fileUrls[g['File ID']] || '';
          return '<div class="rounded-lg border border-outline-variant overflow-hidden bg-surface-container flex flex-col">' +
            (img ? '<img src="' + img + '" alt="' + escapeHtml(g.Judul) + '" class="h-32 w-full object-cover">' : '<div class="h-32 bg-surface-container-low flex items-center justify-center text-label-sm text-on-surface-variant">Foto</div>') +
            '<div class="p-3 flex-1 flex flex-col gap-1">' +
              '<h3 class="font-title text-title-md line-clamp-1">' + escapeHtml(g.Judul) + '</h3>' +
              '<p class="text-label-sm text-on-surface-variant">' + escapeHtml(g['Tanggal Kegiatan'] || '') + '</p>' +
              '<div class="pt-2 mt-auto flex gap-2">' +
                '<button type="button" data-edit-gal="' + g.ID + '" class="px-3 py-1 rounded border border-outline-variant text-primary text-label-sm">Edit</button>' +
                '<button type="button" data-del-gal="' + g.ID + '" class="px-3 py-1 rounded border border-outline-variant text-error text-label-sm">Hapus</button>' +
              '</div></div></div>';
        }).join('')
      : '<p class="text-body-md text-on-surface-variant">Belum ada foto galeri.</p>';
  }

  function renderStaffRows() {
    const el = $('prof-staff-list');
    if (!el) return;
    el.innerHTML = state.staffRows.length
      ? state.staffRows.map(function (st, idx) {
          return '<div class="grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-3 rounded-md border border-outline-variant bg-surface-container" data-staff-idx="' + idx + '">' +
            '<input type="text" data-staff-field="nama" data-idx="' + idx + '" value="' + escapeHtml(st.nama || '') + '" placeholder="Nama Pegawai *" class="md:col-span-4 rounded-md border border-outline-variant px-3 py-1.5 text-body-md bg-surface">' +
            '<input type="text" data-staff-field="jabatan" data-idx="' + idx + '" value="' + escapeHtml(st.jabatan || '') + '" placeholder="Jabatan *" class="md:col-span-4 rounded-md border border-outline-variant px-3 py-1.5 text-body-md bg-surface">' +
            '<div class="md:col-span-3 flex items-center gap-2"><input type="file" accept="image/png,image/jpeg,image/webp" data-staff-file="' + idx + '" class="text-label-sm w-full"><span class="text-label-sm text-success shrink-0">' + (st.fileId ? 'Foto OK' : '') + '</span></div>' +
            '<button type="button" data-remove-staff="' + idx + '" class="md:col-span-1 px-2.5 py-1.5 rounded border border-outline-variant text-error text-label-sm">Hapus</button>' +
          '</div>';
        }).join('')
      : '<p class="text-label-md text-on-surface-variant">Belum ada data pegawai. Klik "+ Tambah Pegawai" untuk menambahkan.</p>';
  }

  function fillProfileForm() {
    const p = state.content.profile || {};
    if ($('prof-office-file-id')) $('prof-office-file-id').value = p.fotoKantorFileId || '';
    if ($('prof-in-sejarah')) $('prof-in-sejarah').value = p.sejarah || '';
    if ($('prof-in-visi')) $('prof-in-visi').value = p.visi || '';
    if ($('prof-in-misi')) $('prof-in-misi').value = p.misi || '';
    if ($('prof-in-tugas')) $('prof-in-tugas').value = p.tugas || '';
    if ($('prof-in-fungsi')) $('prof-in-fungsi').value = p.fungsi || '';
    if ($('prof-in-struktur')) $('prof-in-struktur').value = p.strukturOrganisasi || '';
    state.staffRows = Array.isArray(p.pegawai) ? p.pegawai.map(function (item) {
      return { nama: item.nama || '', jabatan: item.jabatan || '', fileId: item.fileId || '' };
    }) : [];
    renderStaffRows();
  }

  function renderStatAdminList() {
    const el = $('stat-admin-list');
    if (!el) return;
    const stats = state.content.statistics || [];
    el.innerHTML = stats.length
      ? stats.map(function (st) {
          return '<div class="p-3 rounded-md border border-outline-variant bg-surface-container flex items-center justify-between gap-3">' +
            '<div><span class="font-label text-label-sm text-primary">' + escapeHtml(st.Kategori) + ' • ' + escapeHtml(st.Tahun) + '</span>' +
            '<p class="font-medium text-on-surface">' + escapeHtml(st.Indikator) + ': <strong class="text-primary">' + escapeHtml(st.Nilai) + '</strong> ' + escapeHtml(st.Satuan || '') + '</p></div>' +
            '<div class="flex gap-1.5 shrink-0">' +
              '<button type="button" data-edit-stat="' + st.ID + '" class="px-2.5 py-1 rounded border border-outline-variant text-primary text-label-sm">Edit</button>' +
              '<button type="button" data-del-stat="' + st.ID + '" class="px-2.5 py-1 rounded border border-outline-variant text-error text-label-sm">Hapus</button>' +
            '</div></div>';
        }).join('')
      : '<p class="text-body-md text-on-surface-variant">Belum ada indikator statistik tercatat.</p>';
  }

  function renderServiceList() {
    const el = $('srv-list');
    if (!el) return;
    const items = state.content.services || [];
    el.innerHTML = items.length
      ? items.map(function (sv) {
          const active = String(sv.Aktif) === 'true' || sv.Aktif === true;
          return '<div class="p-3.5 rounded-md border border-outline-variant bg-surface-container flex items-start justify-between gap-3">' +
            '<div><span class="font-label text-label-sm text-primary">Urutan #' + escapeHtml(sv.Urutan || 1) + ' • ' + (active ? 'Tampil' : 'Sembunyi') + '</span>' +
            '<h3 class="font-title text-title-md">' + escapeHtml(sv.Nama) + '</h3>' +
            '<p class="text-label-md text-on-surface-variant line-clamp-2">' + escapeHtml(sv.Deskripsi || '') + '</p></div>' +
            '<div class="flex gap-1.5 shrink-0">' +
              '<button type="button" data-edit-srv="' + sv.ID + '" class="px-2.5 py-1 rounded border border-outline-variant text-primary text-label-sm">Edit</button>' +
              '<button type="button" data-del-srv="' + sv.ID + '" class="px-2.5 py-1 rounded border border-outline-variant text-error text-label-sm">Hapus</button>' +
            '</div></div>';
        }).join('')
      : '<p class="text-body-md text-on-surface-variant">Belum ada layanan tercatat.</p>';
  }

  function fillSettingsForm() {
    const s = state.content.settings || {};
    if ($('set-instansi')) $('set-instansi').value = s.namaInstansi || 'BPS Kabupaten Kuantan Singingi';
    if ($('set-jam')) $('set-jam').value = s.jamLayanan || '';
    if ($('set-telepon')) $('set-telepon').value = s.telepon || '';
    if ($('set-email')) $('set-email').value = s.email || '';
    if ($('set-alamat')) $('set-alamat').value = s.alamat || '';
    if ($('set-ig')) $('set-ig').value = s.instagram || '';
    if ($('set-yt')) $('set-yt').value = s.youtube || '';
    if ($('set-web')) $('set-web').value = s.website || '';
    if ($('set-hero-badge')) $('set-hero-badge').value = s.heroBadge || '';
    if ($('set-hero-title')) $('set-hero-title').value = s.heroTitle || '';
    if ($('set-hero-subtitle')) $('set-hero-subtitle').value = s.heroSubtitle || '';
    if ($('set-footer')) $('set-footer').value = s.footerText || '';
  }

  /* ==================== EVENT BINDINGS ==================== */

  function bindAllEvents() {
    // Login UI
    $('toggle-pass-btn')?.addEventListener('click', function () {
      const inp = $('login-password');
      if (inp) inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    $('toggle-api-box-btn')?.addEventListener('click', function () {
      $('login-api-config-box')?.classList.toggle('hidden');
      const urlEl = $('login-gas-url');
      if (urlEl && !urlEl.value) urlEl.value = Cfg.getApiUrl();
    });

    $('admin-login-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      const customUrl = String($('login-gas-url')?.value || '').trim();
      if (customUrl) Cfg.setApiUrl(customUrl);

      const errBox = $('login-error-box');
      const errMsg = $('login-error-msg');
      const submitBtn = $('login-submit-btn');
      const btnText = $('login-btn-text');

      errBox?.classList.add('hidden');
      const user = String($('login-username')?.value || '').trim();
      const pass = String($('login-password')?.value || '');
      if (!user || !pass) {
        if (errMsg) errMsg.textContent = 'Username dan password wajib diisi.';
        errBox?.classList.remove('hidden');
        return;
      }
      if (!Api.isConfigured()) {
        if (errMsg) errMsg.textContent = 'URL Backend Apps Script belum diatur. Klik "Atur URL API".';
        errBox?.classList.remove('hidden');
        $('login-api-config-box')?.classList.remove('hidden');
        return;
      }

      if (submitBtn) submitBtn.disabled = true;
      if (btnText) btnText.textContent = 'MEMVERIFIKASI...';
      try {
        const res = await Api.adminLogin(user, pass);
        if (!res || !res.success) {
          throw new Error((res && (res.message || res.error)) || 'Username atau password salah.');
        }
        showToast('Login berhasil. Selamat datang, ' + res.username + '.', 'success');
        showWorkspaceScreen(res.username);
        await loadAllAdminData();
      } catch (err) {
        if (errMsg) errMsg.textContent = err.message || 'Gagal melakukan login.';
        errBox?.classList.remove('hidden');
      } finally {
        if (submitBtn) submitBtn.disabled = false;
        if (btnText) btnText.textContent = 'Masuk ke Dashboard';
      }
    });

    $('admin-logout-btn')?.addEventListener('click', async function () {
      await Api.adminLogout();
      showToast('Anda telah keluar dari Dashboard Admin.', 'info');
      showLoginScreen();
    });

    // Navigation & drawer
    document.querySelectorAll('.admin-nav-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(btn.getAttribute('data-tab'));
      });
    });

    $('admin-menu-toggle')?.addEventListener('click', function () {
      const sb = $('admin-sidebar');
      if (!sb) return;
      const isHidden = sb.classList.contains('hidden');
      if (isHidden) {
        sb.classList.remove('hidden');
        sb.classList.add('fixed', 'inset-y-0', 'left-0', 'flex', 'shadow-xl');
      } else {
        sb.classList.add('hidden');
        sb.classList.remove('fixed', 'inset-y-0', 'left-0', 'flex', 'shadow-xl');
      }
    });

    $('admin-refresh-btn')?.addEventListener('click', function () {
      loadAllAdminData();
    });

    // Modals close & confirm
    document.querySelectorAll('[data-close]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        closeModal(btn.getAttribute('data-close'));
      });
    });

    $('confirm-delete-ok')?.addEventListener('click', async function () {
      const fn = state.pendingDelete;
      state.pendingDelete = null;
      closeModal('confirm-delete-modal');
      if (typeof fn === 'function') await fn();
    });

    // Dashboard export shortcuts
    $('dash-export-excel')?.addEventListener('click', exportGuestbookExcel);
    $('dash-print-btn')?.addEventListener('click', function () { window.print(); });

    // Guestbook filters, pagination & exports
    $('gb-filter-search')?.addEventListener('input', applyGuestbookFilters);
    $('gb-filter-date')?.addEventListener('change', applyGuestbookFilters);
    $('gb-filter-purpose')?.addEventListener('change', applyGuestbookFilters);
    $('gb-filter-reset')?.addEventListener('click', function () {
      if ($('gb-filter-search')) $('gb-filter-search').value = '';
      if ($('gb-filter-date')) $('gb-filter-date').value = '';
      if ($('gb-filter-purpose')) $('gb-filter-purpose').value = '';
      applyGuestbookFilters();
    });
    $('gb-prev-page')?.addEventListener('click', function () {
      if (state.gbPage > 1) { state.gbPage--; renderGuestbookTable(); }
    });
    $('gb-next-page')?.addEventListener('click', function () {
      state.gbPage++; renderGuestbookTable();
    });
    $('gb-export-excel')?.addEventListener('click', exportGuestbookExcel);
    $('gb-export-pdf')?.addEventListener('click', exportGuestbookPdf);
    $('gb-print-btn')?.addEventListener('click', function () { window.print(); });

    $('gb-table-body')?.addEventListener('click', function (ev) {
      const btn = ev.target.closest('button[data-gb-action]');
      if (!btn) return;
      const nomor = Number(btn.getAttribute('data-nomor'));
      const item = state.guestbookAll.find(function (x) { return x.nomor === nomor; });
      if (!item) return;
      const act = btn.getAttribute('data-gb-action');
      if (act === 'sig') openSignatureModal(item);
      else if (act === 'detail') openGuestbookDetail(item);
      else if (act === 'edit') openGuestbookEdit(item);
      else if (act === 'delete') {
        openConfirmDelete('Hapus kunjungan #' + item.nomor + ' (' + item.namaLengkap + ') secara permanen dari Google Sheets?', async function () {
          try {
            const res = await Api.postAdmin('guestbookDelete', { nomor: item.nomor });
            showToast(res.message || 'Data kunjungan dihapus.', 'success');
            await loadAllAdminData();
          } catch (err) {
            showToast(err.message || 'Gagal menghapus data.', 'error');
          }
        });
      }
    });

    $('gb-edit-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        const res = await Api.postAdmin('guestbookUpdate', {
          data: {
            nomor: Number($('gb-edit-nomor').value),
            namaLengkap: $('gb-edit-nama').value.trim(),
            jenisKelamin: $('gb-edit-gender').value.trim(),
            instansi: $('gb-edit-instansi').value.trim(),
            nomorHp: $('gb-edit-hp').value.trim(),
            email: $('gb-edit-email').value.trim(),
            alamat: $('gb-edit-alamat').value.trim(),
            tujuanKunjungan: $('gb-edit-tujuan').value.trim(),
            keterangan: $('gb-edit-ket').value.trim()
          }
        });
        closeModal('gb-edit-modal');
        showToast(res.message || 'Data kunjungan diperbarui.', 'success');
        await loadAllAdminData();
      } catch (err) {
        showToast(err.message || 'Gagal memperbarui data.', 'error');
      }
    });

    // TAB 3: Hero Slider CRUD
    function resetHeroForm() {
      $('hero-form')?.reset();
      $('hero-id').value = '';
      $('hero-file-id').value = '';
    }
    $('hero-reset-btn')?.addEventListener('click', resetHeroForm);
    $('hero-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        let fileId = $('hero-file-id').value;
        const f = $('hero-file-input')?.files?.[0];
        if (f) {
          const isVid = String(f.type || '').indexOf('video/') === 0 || /\.(mp4|webm|m4v)$/i.test(f.name || '');
          showToast(isVid ? 'Mengunggah video slide hero...' : 'Mengunggah foto slide hero...', 'info');
          const up = isVid ? await Api.uploadVideoFile(f) : await Api.uploadImageFile(f, 1600);
          fileId = up.fileId;
        }
        const res = await Api.postAdmin('heroSave', {
          data: {
            id: $('hero-id').value || null,
            judul: $('hero-judul').value.trim(),
            subjudul: $('hero-subjudul').value.trim(),
            urutan: Number($('hero-urutan').value) || 1,
            aktif: $('hero-aktif').value === 'true',
            fileId: fileId
          }
        });
        resetHeroForm();
        showToast(res.message || 'Slide hero disimpan.', 'success');
        await loadAllAdminData();
      } catch (err) {
        showToast(err.message || 'Gagal menyimpan slide hero.', 'error');
      }
    });
    $('hero-list')?.addEventListener('click', function (ev) {
      const editBtn = ev.target.closest('[data-edit-hero]');
      if (editBtn) {
        const s = state.content.heroSlides.find(function (x) { return String(x.ID) === editBtn.getAttribute('data-edit-hero'); });
        if (!s) return;
        $('hero-id').value = s.ID;
        $('hero-file-id').value = s['File ID'] || '';
        $('hero-judul').value = s.Judul || '';
        $('hero-subjudul').value = s.Subjudul || '';
        $('hero-urutan').value = s.Urutan || 1;
        $('hero-aktif').value = String(s.Aktif) === 'false' ? 'false' : 'true';
        return;
      }
      const delBtn = ev.target.closest('[data-del-hero]');
      if (delBtn) {
        const id = delBtn.getAttribute('data-del-hero');
        openConfirmDelete('Hapus slide hero #' + id + '?', async function () {
          try {
            await Api.postAdmin('heroDelete', { id: id });
            showToast('Slide hero dihapus.', 'success');
            await loadAllAdminData();
          } catch (err) { showToast(err.message, 'error'); }
        });
      }
    });

    // TAB 4: Logo CRUD + preview
    function resetLogoForm() {
      $('logo-form')?.reset();
      $('logo-id').value = '';
      $('logo-file-id').value = '';
      $('logo-preview-box')?.classList.add('hidden');
    }
    $('logo-reset-btn')?.addEventListener('click', resetLogoForm);
    $('logo-file-input')?.addEventListener('change', async function () {
      const f = this.files && this.files[0];
      if (!f) return;
      try {
        const dataUrl = await Api.readFileAsDataUrl(f);
        if ($('logo-preview-img')) $('logo-preview-img').src = dataUrl;
        $('logo-preview-box')?.classList.remove('hidden');
      } catch (e) {}
    });
    $('logo-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        let fileId = $('logo-file-id').value;
        const f = $('logo-file-input')?.files?.[0];
        if (f) {
          const up = await Api.uploadImageFile(f, 512);
          fileId = up.fileId;
        }
        const res = await Api.postAdmin('logoSave', {
          data: {
            id: $('logo-id').value || null,
            jenis: $('logo-jenis').value,
            label: $('logo-label').value.trim(),
            tinggiPx: Number($('logo-tinggi').value) || 40,
            urutan: Number($('logo-urutan').value) || 1,
            aktif: $('logo-aktif').value === 'true',
            fileId: fileId
          }
        });
        resetLogoForm();
        showToast(res.message || 'Logo disimpan.', 'success');
        await loadAllAdminData();
      } catch (err) {
        showToast(err.message || 'Gagal menyimpan logo.', 'error');
      }
    });
    $('logo-list')?.addEventListener('click', function (ev) {
      const editBtn = ev.target.closest('[data-edit-logo]');
      if (editBtn) {
        const l = state.content.logos.find(function (x) { return String(x.ID) === editBtn.getAttribute('data-edit-logo'); });
        if (!l) return;
        $('logo-id').value = l.ID;
        $('logo-file-id').value = l['File ID'] || '';
        $('logo-jenis').value = l.Jenis || 'Logo BPS';
        $('logo-label').value = l.Label || '';
        $('logo-tinggi').value = l.TinggiPx || 40;
        $('logo-urutan').value = l.Urutan || 1;
        $('logo-aktif').value = String(l.Aktif) === 'false' ? 'false' : 'true';
        if (state.fileUrls[l['File ID']]) {
          $('logo-preview-img').src = state.fileUrls[l['File ID']];
          $('logo-preview-box')?.classList.remove('hidden');
        }
        return;
      }
      const delBtn = ev.target.closest('[data-del-logo]');
      if (delBtn) {
        const id = delBtn.getAttribute('data-del-logo');
        openConfirmDelete('Hapus logo #' + id + '?', async function () {
          try {
            await Api.postAdmin('logoDelete', { id: id });
            showToast('Logo dihapus.', 'success');
            await loadAllAdminData();
          } catch (err) { showToast(err.message, 'error'); }
        });
      }
    });

    // TAB 5: Berita CRUD
    function resetNewsForm() {
      $('news-form')?.reset();
      $('news-id').value = '';
      $('news-file-id').value = '';
    }
    $('news-reset-btn')?.addEventListener('click', resetNewsForm);
    $('news-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        let fileId = $('news-file-id').value;
        const f = $('news-file-input')?.files?.[0];
        if (f) {
          const up = await Api.uploadImageFile(f, 1280);
          fileId = up.fileId;
        }
        const res = await Api.postAdmin('newsSave', {
          data: {
            id: $('news-id').value || null,
            judul: $('news-judul').value.trim(),
            kategori: $('news-kategori').value.trim(),
            tanggal: $('news-tanggal').value.trim(),
            status: $('news-status').value,
            ringkasan: $('news-ringkasan').value.trim(),
            konten: $('news-konten').value.trim(),
            fileId: fileId
          }
        });
        resetNewsForm();
        showToast(res.message || 'Berita berhasil disimpan.', 'success');
        await loadAllAdminData();
      } catch (err) { showToast(err.message || 'Gagal menyimpan berita.', 'error'); }
    });
    $('news-list')?.addEventListener('click', function (ev) {
      const editBtn = ev.target.closest('[data-edit-news]');
      if (editBtn) {
        const n = state.content.news.find(function (x) { return String(x.ID) === editBtn.getAttribute('data-edit-news'); });
        if (!n) return;
        $('news-id').value = n.ID;
        $('news-file-id').value = n['File ID'] || '';
        $('news-judul').value = n.Judul || '';
        $('news-kategori').value = n.Kategori || 'Berita Utama';
        $('news-tanggal').value = formatDateIsoForInput(n.Tanggal);
        $('news-status').value = n.Status || 'Terbit';
        $('news-ringkasan').value = n.Ringkasan || '';
        $('news-konten').value = n.Konten || '';
        return;
      }
      const delBtn = ev.target.closest('[data-del-news]');
      if (delBtn) {
        const id = delBtn.getAttribute('data-del-news');
        openConfirmDelete('Hapus berita #' + id + '?', async function () {
          try {
            await Api.postAdmin('newsDelete', { id: id });
            showToast('Berita dihapus.', 'success');
            await loadAllAdminData();
          } catch (err) { showToast(err.message, 'error'); }
        });
      }
    });

    // TAB 6: Publikasi CRUD
    function resetPubForm() {
      $('pub-form')?.reset();
      $('pub-id').value = '';
      $('pub-cover-id').value = '';
      $('pub-pdf-id').value = '';
    }
    $('pub-reset-btn')?.addEventListener('click', resetPubForm);
    $('pub-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        let coverId = $('pub-cover-id').value;
        let pdfId = $('pub-pdf-id').value;
        const coverFile = $('pub-cover-input')?.files?.[0];
        const pdfFile = $('pub-pdf-input')?.files?.[0];
        if (coverFile) coverId = (await Api.uploadImageFile(coverFile, 1000)).fileId;
        if (pdfFile) pdfId = (await Api.uploadPdfFile(pdfFile)).fileId;

        const res = await Api.postAdmin('publicationSave', {
          data: {
            id: $('pub-id').value || null,
            judul: $('pub-judul').value.trim(),
            tahun: Number($('pub-tahun').value) || 2026,
            kategori: $('pub-kategori').value.trim(),
            status: $('pub-status').value,
            deskripsi: $('pub-deskripsi').value.trim(),
            coverFileId: coverId,
            pdfFileId: pdfId
          }
        });
        resetPubForm();
        showToast(res.message || 'Publikasi disimpan.', 'success');
        await loadAllAdminData();
      } catch (err) { showToast(err.message || 'Gagal menyimpan publikasi.', 'error'); }
    });
    $('pub-list')?.addEventListener('click', function (ev) {
      const editBtn = ev.target.closest('[data-edit-pub]');
      if (editBtn) {
        const p = state.content.publications.find(function (x) { return String(x.ID) === editBtn.getAttribute('data-edit-pub'); });
        if (!p) return;
        $('pub-id').value = p.ID;
        $('pub-cover-id').value = p['Cover File ID'] || '';
        $('pub-pdf-id').value = p['PDF File ID'] || '';
        $('pub-judul').value = p.Judul || '';
        $('pub-tahun').value = p.Tahun || 2026;
        $('pub-kategori').value = p.Kategori || 'Umum';
        $('pub-status').value = p.Status || 'Terbit';
        $('pub-deskripsi').value = p.Deskripsi || '';
        return;
      }
      const delBtn = ev.target.closest('[data-del-pub]');
      if (delBtn) {
        const id = delBtn.getAttribute('data-del-pub');
        openConfirmDelete('Hapus publikasi #' + id + '?', async function () {
          try {
            await Api.postAdmin('publicationDelete', { id: id });
            showToast('Publikasi dihapus.', 'success');
            await loadAllAdminData();
          } catch (err) { showToast(err.message, 'error'); }
        });
      }
    });

    // TAB 7: Galeri CRUD
    function resetGalForm() {
      $('gallery-form')?.reset();
      $('gal-id').value = '';
      $('gal-file-id').value = '';
    }
    $('gal-reset-btn')?.addEventListener('click', resetGalForm);
    $('gallery-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        let fileId = $('gal-file-id').value;
        const f = $('gal-file-input')?.files?.[0];
        if (f) fileId = (await Api.uploadImageFile(f, 1280)).fileId;
        const res = await Api.postAdmin('gallerySave', {
          data: {
            id: $('gal-id').value || null,
            judul: $('gal-judul').value.trim(),
            keterangan: $('gal-keterangan').value.trim(),
            tanggal: $('gal-tanggal').value.trim(),
            urutan: Number($('gal-urutan').value) || 1,
            fileId: fileId
          }
        });
        resetGalForm();
        showToast(res.message || 'Foto galeri disimpan.', 'success');
        await loadAllAdminData();
      } catch (err) { showToast(err.message || 'Gagal menyimpan foto galeri.', 'error'); }
    });
    $('gal-list')?.addEventListener('click', function (ev) {
      const editBtn = ev.target.closest('[data-edit-gal]');
      if (editBtn) {
        const g = state.content.gallery.find(function (x) { return String(x.ID) === editBtn.getAttribute('data-edit-gal'); });
        if (!g) return;
        $('gal-id').value = g.ID;
        $('gal-file-id').value = g['File ID'] || '';
        $('gal-judul').value = g.Judul || '';
        $('gal-keterangan').value = g.Keterangan || '';
        $('gal-tanggal').value = formatDateIsoForInput(g['Tanggal Kegiatan']);
        $('gal-urutan').value = g.Urutan || 1;
        return;
      }
      const delBtn = ev.target.closest('[data-del-gal]');
      if (delBtn) {
        const id = delBtn.getAttribute('data-del-gal');
        openConfirmDelete('Hapus foto galeri #' + id + '?', async function () {
          try {
            await Api.postAdmin('galleryDelete', { id: id });
            showToast('Foto galeri dihapus.', 'success');
            await loadAllAdminData();
          } catch (err) { showToast(err.message, 'error'); }
        });
      }
    });

    // TAB 8: Profil BPS + Pegawai
    $('add-staff-row-btn')?.addEventListener('click', function () {
      state.staffRows.push({ nama: '', jabatan: '', fileId: '' });
      renderStaffRows();
    });
    $('prof-staff-list')?.addEventListener('input', function (ev) {
      const idx = ev.target.getAttribute('data-idx');
      const field = ev.target.getAttribute('data-staff-field');
      if (idx !== null && field && state.staffRows[Number(idx)]) {
        state.staffRows[Number(idx)][field] = ev.target.value;
      }
    });
    $('prof-staff-list')?.addEventListener('change', async function (ev) {
      const idx = ev.target.getAttribute('data-staff-file');
      if (idx === null) return;
      const f = ev.target.files && ev.target.files[0];
      if (!f) return;
      try {
        showToast('Mengunggah foto pegawai...', 'info');
        const up = await Api.uploadImageFile(f, 800);
        state.staffRows[Number(idx)].fileId = up.fileId;
        renderStaffRows();
        showToast('Foto pegawai berhasil diunggah.', 'success');
      } catch (err) { showToast(err.message || 'Gagal unggah foto pegawai.', 'error'); }
    });
    $('prof-staff-list')?.addEventListener('click', function (ev) {
      const btn = ev.target.closest('[data-remove-staff]');
      if (!btn) return;
      state.staffRows.splice(Number(btn.getAttribute('data-remove-staff')), 1);
      renderStaffRows();
    });
    $('profile-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        let officeFileId = $('prof-office-file-id').value;
        const f = $('prof-office-file')?.files?.[0];
        if (f) officeFileId = (await Api.uploadImageFile(f, 1400)).fileId;

        const cleanStaff = state.staffRows.filter(function (s) { return String(s.nama || '').trim().length > 0; });
        const res = await Api.postAdmin('profileSave', {
          data: {
            sejarah: $('prof-in-sejarah').value.trim(),
            visi: $('prof-in-visi').value.trim(),
            misi: $('prof-in-misi').value.trim(),
            tugas: $('prof-in-tugas').value.trim(),
            fungsi: $('prof-in-fungsi').value.trim(),
            strukturOrganisasi: $('prof-in-struktur').value.trim(),
            fotoKantorFileId: officeFileId,
            pegawai: cleanStaff
          }
        });
        showToast(res.message || 'Profil BPS berhasil disimpan.', 'success');
        await loadAllAdminData();
      } catch (err) { showToast(err.message || 'Gagal menyimpan profil BPS.', 'error'); }
    });

    // TAB 9: Data Statistik CRUD + Batch Import
    function resetStatForm() {
      $('stat-form')?.reset();
      $('stat-id').value = '';
    }
    $('stat-reset-btn')?.addEventListener('click', resetStatForm);
    $('stat-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        const res = await Api.postAdmin('statSave', {
          data: {
            id: $('stat-id').value || null,
            kategori: $('stat-kategori').value,
            tahun: Number($('stat-tahun').value) || 2025,
            indikator: $('stat-indikator').value.trim(),
            nilai: $('stat-nilai').value.trim(),
            satuan: $('stat-satuan').value.trim(),
            kelompok: $('stat-kelompok').value.trim(),
            sumber: $('stat-sumber').value.trim()
          }
        });
        resetStatForm();
        showToast(res.message || 'Data statistik disimpan.', 'success');
        await loadAllAdminData();
      } catch (err) { showToast(err.message || 'Gagal menyimpan statistik.', 'error'); }
    });
    $('stat-batch-file')?.addEventListener('change', async function () {
      const f = this.files && this.files[0];
      if (!f) return;
      try {
        let rows = [];
        if (window.XLSX && !/\.csv$/i.test(f.name)) {
          const buf = await f.arrayBuffer();
          const wb = window.XLSX.read(buf, { type: 'array' });
          const ws = wb.Sheets[wb.SheetNames[0]];
          rows = window.XLSX.utils.sheet_to_json(ws);
        } else {
          const text = await f.text();
          const lines = text.split(/\r?\n/).filter(Boolean);
          const hdrs = (lines.shift() || '').split(',').map(function (h) { return h.trim(); });
          rows = lines.map(function (line) {
            const cols = line.split(',');
            const obj = {};
            hdrs.forEach(function (h, i) { obj[h] = (cols[i] || '').trim(); });
            return obj;
          });
        }
        const items = rows.map(function (r) {
          return {
            kategori: r.Kategori || r.kategori || 'Kependudukan',
            tahun: Number(r.Tahun || r.tahun) || 2025,
            indikator: r.Indikator || r.indikator || '',
            nilai: r.Nilai || r.nilai || '',
            satuan: r.Satuan || r.satuan || '',
            kelompok: r.Kelompok || r.kelompok || '',
            sumber: r.Sumber || r.sumber || 'BPS Kabupaten Kuantan Singingi'
          };
        }).filter(function (x) { return x.indikator && x.nilai !== ''; });

        if (!items.length) throw new Error('Tidak ada baris data valid ditemukan pada file.');
        const res = await Api.postAdmin('statBatchSave', { items: items });
        showToast(res.message || 'Impor batch berhasil.', 'success');
        this.value = '';
        await loadAllAdminData();
      } catch (err) { showToast(err.message || 'Gagal impor batch.', 'error'); }
    });
    $('stat-admin-list')?.addEventListener('click', function (ev) {
      const editBtn = ev.target.closest('[data-edit-stat]');
      if (editBtn) {
        const s = state.content.statistics.find(function (x) { return String(x.ID) === editBtn.getAttribute('data-edit-stat'); });
        if (!s) return;
        $('stat-id').value = s.ID;
        $('stat-kategori').value = s.Kategori || 'Kependudukan';
        $('stat-tahun').value = s.Tahun || 2025;
        $('stat-indikator').value = s.Indikator || '';
        $('stat-nilai').value = s.Nilai || '';
        $('stat-satuan').value = s.Satuan || '';
        $('stat-kelompok').value = s.Kelompok || '';
        $('stat-sumber').value = s.Sumber || 'BPS Kabupaten Kuantan Singingi';
        return;
      }
      const delBtn = ev.target.closest('[data-del-stat]');
      if (delBtn) {
        const id = delBtn.getAttribute('data-del-stat');
        openConfirmDelete('Hapus data statistik #' + id + '?', async function () {
          try {
            await Api.postAdmin('statDelete', { id: id });
            showToast('Data statistik dihapus.', 'success');
            await loadAllAdminData();
          } catch (err) { showToast(err.message, 'error'); }
        });
      }
    });

    // TAB 10: Layanan CRUD
    function resetSrvForm() {
      $('service-form')?.reset();
      $('srv-id').value = '';
      $('srv-file-id').value = '';
    }
    $('srv-reset-btn')?.addEventListener('click', resetSrvForm);
    $('service-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        let fileId = $('srv-file-id').value;
        const f = $('srv-file-input')?.files?.[0];
        if (f) fileId = (await Api.uploadImageFile(f, 800)).fileId;
        const res = await Api.postAdmin('serviceSave', {
          data: {
            id: $('srv-id').value || null,
            nama: $('srv-nama').value.trim(),
            deskripsi: $('srv-deskripsi').value.trim(),
            ikon: $('srv-ikon').value.trim() || 'headset',
            urutan: Number($('srv-urutan').value) || 1,
            aktif: $('srv-aktif').value === 'true',
            infoPelayanan: $('srv-info').value.trim(),
            link: $('srv-link').value.trim(),
            fileId: fileId
          }
        });
        resetSrvForm();
        showToast(res.message || 'Layanan disimpan.', 'success');
        await loadAllAdminData();
      } catch (err) { showToast(err.message || 'Gagal menyimpan layanan.', 'error'); }
    });
    $('srv-list')?.addEventListener('click', function (ev) {
      const editBtn = ev.target.closest('[data-edit-srv]');
      if (editBtn) {
        const sv = state.content.services.find(function (x) { return String(x.ID) === editBtn.getAttribute('data-edit-srv'); });
        if (!sv) return;
        $('srv-id').value = sv.ID;
        $('srv-file-id').value = sv['File ID'] || '';
        $('srv-nama').value = sv.Nama || '';
        $('srv-deskripsi').value = sv.Deskripsi || '';
        $('srv-ikon').value = sv.Ikon || 'headset';
        $('srv-urutan').value = sv.Urutan || 1;
        $('srv-aktif').value = String(sv.Aktif) === 'false' ? 'false' : 'true';
        $('srv-info').value = sv.InfoPelayanan || '';
        $('srv-link').value = sv.Link || '';
        return;
      }
      const delBtn = ev.target.closest('[data-del-srv]');
      if (delBtn) {
        const id = delBtn.getAttribute('data-del-srv');
        openConfirmDelete('Hapus layanan #' + id + '?', async function () {
          try {
            await Api.postAdmin('serviceDelete', { id: id });
            showToast('Layanan dihapus.', 'success');
            await loadAllAdminData();
          } catch (err) { showToast(err.message, 'error'); }
        });
      }
    });

    // TAB 11: Pengaturan Website
    $('settings-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        const res = await Api.postAdmin('settingsSave', {
          data: {
            namaInstansi: $('set-instansi').value.trim(),
            jamLayanan: $('set-jam').value.trim(),
            telepon: $('set-telepon').value.trim(),
            email: $('set-email').value.trim(),
            alamat: $('set-alamat').value.trim(),
            instagram: $('set-ig').value.trim(),
            youtube: $('set-yt').value.trim(),
            website: $('set-web').value.trim(),
            heroBadge: $('set-hero-badge').value.trim(),
            heroTitle: $('set-hero-title').value.trim(),
            heroSubtitle: $('set-hero-subtitle').value.trim(),
            footerText: $('set-footer').value.trim()
          }
        });
        showToast(res.message || 'Pengaturan website disimpan.', 'success');
        await loadAllAdminData();
      } catch (err) { showToast(err.message || 'Gagal menyimpan pengaturan.', 'error'); }
    });
  }

  document.addEventListener('DOMContentLoaded', async function () {
    refreshIcons();
    bindAllEvents();

    if (Api.isConfigured() && Api.getToken()) {
      try {
        const session = await Api.verifySession();
        if (session && session.valid) {
          showWorkspaceScreen(session.username);
          await loadAllAdminData();
          return;
        }
      } catch (e) {}
    }
    showLoginScreen();
  });
})();
