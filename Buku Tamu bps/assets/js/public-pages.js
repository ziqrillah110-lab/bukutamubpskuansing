/**
 * Controller untuk halaman publik:
 * Profil BPS, Data & Statistik, Publikasi, Berita & Kegiatan, Layanan, dan Kontak.
 */
(function () {
  'use strict';

  const { escapeHtml, refreshIcons, showToast, initMobileMenu, renderHeaderLogos, applyWebsiteSettingsToShell, triggerBlobDownload } = window.BpsShell;

  document.addEventListener('DOMContentLoaded', async function () {
    refreshIcons();
    initMobileMenu();

    const pageType = document.body.getAttribute('data-public-page') || '';
    let portal = null;
    let fileMap = {};

    if (window.BpsApi.isConfigured()) {
      try {
        portal = await window.BpsApi.getPublicPortal();
        if (portal && portal.success) {
          applyWebsiteSettingsToShell(portal.settings);
          const ids = [];
          (portal.logos || []).forEach(function (l) { if (l['File ID']) ids.push(l['File ID']); });
          if (pageType === 'profil' && portal.profile) {
            if (portal.profile.fotoKantorFileId) ids.push(portal.profile.fotoKantorFileId);
            (portal.profile.pegawai || []).forEach(function (p) { if (p.fileId) ids.push(p.fileId); });
            (portal.gallery || []).forEach(function (g) { if (g['File ID']) ids.push(g['File ID']); });
          } else if (pageType === 'publikasi') {
            (portal.publications || []).forEach(function (p) { if (p['Cover File ID']) ids.push(p['Cover File ID']); });
          } else if (pageType === 'berita') {
            (portal.news || []).forEach(function (n) { if (n['File ID']) ids.push(n['File ID']); });
            (portal.gallery || []).forEach(function (g) { if (g['File ID']) ids.push(g['File ID']); });
          } else if (pageType === 'layanan') {
            (portal.services || []).forEach(function (s) { if (s['File ID']) ids.push(s['File ID']); });
          }
          if (ids.length) fileMap = await window.BpsApi.getFilesBatch(ids);
          renderHeaderLogos(portal.logos || [], fileMap);
        }
      } catch (err) {
        // Tetap tampilkan struktur halaman dengan placeholder yang rapi
      }
    }

    if (pageType === 'profil') initProfilPage(portal, fileMap);
    else if (pageType === 'statistik') initStatistikPage(portal);
    else if (pageType === 'publikasi') initPublikasiPage(portal, fileMap);
    else if (pageType === 'berita') initBeritaPage(portal, fileMap);
    else if (pageType === 'layanan') initLayananPage(portal, fileMap);
    else if (pageType === 'kontak') initKontakPage(portal);

    refreshIcons();
  });

  function initProfilPage(portal, fileMap) {
    if (!portal || !portal.profile) return;
    const prof = portal.profile;
    const setText = function (id, val, fallback) {
      const el = document.getElementById(id);
      if (el) el.textContent = val || fallback;
    };
    setText('prof-sejarah', prof.sejarah, '[Sejarah BPS Kabupaten Kuantan Singingi — kelola melalui Dashboard Admin]');
    setText('prof-visi', prof.visi, '[Visi resmi instansi — kelola melalui Dashboard Admin]');
    setText('prof-misi', prof.misi, '[Misi resmi instansi — kelola melalui Dashboard Admin]');
    setText('prof-tugas', prof.tugas, '[Tugas pokok BPS Kabupaten — kelola melalui Dashboard Admin]');
    setText('prof-fungsi', prof.fungsi, '[Fungsi utama BPS Kabupaten — kelola melalui Dashboard Admin]');
    setText('prof-struktur', prof.strukturOrganisasi, '[Struktur organisasi BPS Kabupaten Kuantan Singingi — kelola melalui Dashboard Admin]');

    const officeImg = document.getElementById('prof-office-img');
    if (officeImg && prof.fotoKantorFileId && fileMap[prof.fotoKantorFileId]) {
      officeImg.src = fileMap[prof.fotoKantorFileId];
      officeImg.classList.remove('hidden');
    }

    const staffGrid = document.getElementById('prof-pegawai-grid');
    const staff = prof.pegawai || [];
    if (staffGrid && staff.length > 0) {
      staffGrid.innerHTML = staff.map(function (st) {
        const imgUrl = st.fileId && fileMap[st.fileId] ? fileMap[st.fileId] : '';
        const imgHtml = imgUrl
          ? '<img src="' + escapeHtml(imgUrl) + '" alt="' + escapeHtml(st.nama) + '" class="w-full h-56 object-cover">'
          : '<div class="w-full h-56 bg-surface-container-low flex items-center justify-center text-primary"><i data-lucide="user" class="w-12 h-12"></i></div>';
        return '<article class="bg-surface rounded-lg border border-outline-variant overflow-hidden shadow-sm">' +
          imgHtml +
          '<div class="p-4"><h3 class="font-title text-title-md text-on-surface">' + escapeHtml(st.nama) + '</h3>' +
          '<p class="text-body-md text-on-surface-variant">' + escapeHtml(st.jabatan) + '</p></div>' +
        '</article>';
      }).join('');
    }

    const docGrid = document.getElementById('prof-dokumentasi-grid');
    const gal = (portal.gallery || []).slice(0, 6);
    if (docGrid && gal.length > 0) {
      docGrid.innerHTML = gal.map(function (g) {
        const imgUrl = fileMap[g['File ID']] || '';
        if (!imgUrl) return '';
        return '<article class="bg-surface rounded-lg border border-outline-variant overflow-hidden shadow-sm">' +
          '<img src="' + escapeHtml(imgUrl) + '" alt="' + escapeHtml(g.Judul) + '" class="w-full h-48 object-cover">' +
          '<div class="p-4"><h3 class="font-title text-title-md text-on-surface">' + escapeHtml(g.Judul) + '</h3>' +
          '<p class="text-body-md text-on-surface-variant">' + escapeHtml(g.Keterangan) + '</p></div>' +
        '</article>';
      }).join('');
    }
  }

  function initStatistikPage(portal) {
    const stats = (portal && portal.statistics) ? portal.statistics : [];
    const catSelect = document.getElementById('stat-filter-cat');
    const yearSelect = document.getElementById('stat-filter-year');
    const searchInput = document.getElementById('stat-filter-search');
    const tbody = document.getElementById('stat-table-body');
    const kpiGrid = document.getElementById('stat-kpi-grid');
    let chartInst = null;

    const years = Array.from(new Set(stats.map(function (s) { return String(s.Tahun); }).filter(Boolean))).sort().reverse();
    if (yearSelect) {
      yearSelect.innerHTML = '<option value="">Semua Tahun</option>' +
        years.map(function (y) { return '<option value="' + escapeHtml(y) + '">' + escapeHtml(y) + '</option>'; }).join('');
    }

    function getFiltered() {
      const cat = catSelect ? catSelect.value : '';
      const yr = yearSelect ? yearSelect.value : '';
      const q = (searchInput ? searchInput.value : '').toLowerCase().trim();
      return stats.filter(function (s) {
        if (cat && s.Kategori !== cat) return false;
        if (yr && String(s.Tahun) !== String(yr)) return false;
        if (q && (String(s.Indikator) + ' ' + String(s.Kategori) + ' ' + String(s.Sumber)).toLowerCase().indexOf(q) === -1) return false;
        return true;
      });
    }

    function render() {
      const list = getFiltered();
      if (kpiGrid) {
        const top4 = list.slice(0, 4);
        if (top4.length > 0) {
          kpiGrid.innerHTML = top4.map(function (st) {
            return '<article class="bg-surface rounded-lg border border-outline-variant p-5 shadow-sm">' +
              '<span class="font-label text-label-sm px-2.5 py-0.5 rounded-full bg-surface-container-low text-on-primary-container">' + escapeHtml(st.Kategori) + ' • ' + escapeHtml(st.Tahun) + '</span>' +
              '<h3 class="font-title text-title-md text-on-surface mt-2">' + escapeHtml(st.Indikator) + '</h3>' +
              '<p class="font-headline text-headline-md text-primary tabular-nums mt-1">' + escapeHtml(st.Nilai) + (st.Satuan ? ' ' + escapeHtml(st.Satuan) : '') + '</p>' +
              '<p class="font-label text-label-sm text-on-surface-variant mt-1">' + escapeHtml(st.Sumber) + '</p>' +
            '</article>';
          }).join('');
        }
      }

      if (tbody) {
        if (list.length === 0) {
          tbody.innerHTML = '<tr><td colspan="6" class="px-4 py-8 text-center text-on-surface-variant">Belum ada data statistik sesuai filter. Data dapat ditambahkan melalui Dashboard Admin.</td></tr>';
        } else {
          tbody.innerHTML = list.map(function (s) {
            return '<tr class="hover:bg-surface-container">' +
              '<td class="px-4 py-3 font-medium text-on-surface">' + escapeHtml(s.Indikator) + '</td>' +
              '<td class="px-4 py-3"><span class="px-2.5 py-0.5 rounded-full bg-surface-container-low text-on-primary-container font-label text-label-sm">' + escapeHtml(s.Kategori) + '</span></td>' +
              '<td class="px-4 py-3 tabular-nums">' + escapeHtml(s.Tahun) + '</td>' +
              '<td class="px-4 py-3 font-semibold text-primary tabular-nums">' + escapeHtml(s.Nilai) + '</td>' +
              '<td class="px-4 py-3 text-on-surface-variant">' + escapeHtml(s.Satuan || '-') + '</td>' +
              '<td class="px-4 py-3 text-on-surface-variant">' + escapeHtml(s.Sumber || '-') + '</td>' +
            '</tr>';
          }).join('');
        }
      }

      const canvas = document.getElementById('stat-main-chart');
      if (canvas && window.Chart) {
        if (chartInst) chartInst.destroy();
        const chartSlice = list.slice(0, 8);
        chartInst = new window.Chart(canvas.getContext('2d'), {
          type: 'bar',
          data: {
            labels: chartSlice.map(function (s) { return s.Indikator.slice(0, 22); }),
            datasets: [{
              label: 'Nilai Indikator',
              data: chartSlice.map(function (s) {
                const n = parseFloat(String(s.Nilai).replace(/[^0-9.-]/g, ''));
                return isNaN(n) ? 0 : n;
              }),
              backgroundColor: '#C7653D',
              hoverBackgroundColor: '#B95635',
              borderRadius: 6
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true } }
          }
        });
      }
    }

    catSelect?.addEventListener('change', render);
    yearSelect?.addEventListener('change', render);
    searchInput?.addEventListener('input', render);

    document.getElementById('stat-download-csv')?.addEventListener('click', function () {
      const list = getFiltered();
      const csvCell = function (v) {
        let s = String(v === null || v === undefined ? '' : v);
        if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
        return '"' + s.replace(/"/g, '""') + '"';
      };
      const lines = [['Indikator', 'Kategori', 'Tahun', 'Nilai', 'Satuan', 'Sumber'].map(csvCell).join(',')];
      list.forEach(function (it) {
        lines.push([it.Indikator, it.Kategori, it.Tahun, it.Nilai, it.Satuan, it.Sumber].map(csvCell).join(','));
      });
      triggerBlobDownload(new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }), 'Data_Statistik_BPS_Kuansing.csv');
      showToast('File CSV statistik berhasil diunduh.', 'success');
    });

    document.getElementById('stat-download-xlsx')?.addEventListener('click', function () {
      if (!window.XLSX) return;
      const list = getFiltered();
      const rows = [['Indikator', 'Kategori', 'Tahun', 'Nilai', 'Satuan', 'Sumber']];
      list.forEach(function (it) {
        rows.push([it.Indikator, it.Kategori, it.Tahun, it.Nilai, it.Satuan, it.Sumber]);
      });
      const ws = window.XLSX.utils.aoa_to_sheet(rows);
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, ws, 'Data Statistik');
      window.XLSX.writeFile(wb, 'Data_Statistik_BPS_Kuansing.xlsx');
      showToast('File Excel statistik berhasil diunduh.', 'success');
    });

    render();
  }

  function initPublikasiPage(portal, fileMap) {
    const pubs = (portal && portal.publications) ? portal.publications : [];
    const searchEl = document.getElementById('pub-search');
    const yearEl = document.getElementById('pub-year');
    const catEl = document.getElementById('pub-cat');
    const grid = document.getElementById('pub-catalog-grid');
    const modal = document.getElementById('pub-detail-modal');

    const years = Array.from(new Set(pubs.map(function (p) { return String(p.Tahun); }).filter(Boolean))).sort().reverse();
    if (yearEl) {
      yearEl.innerHTML = '<option value="">Semua Tahun</option>' + years.map(function (y) { return '<option value="' + escapeHtml(y) + '">' + escapeHtml(y) + '</option>'; }).join('');
    }
    const cats = Array.from(new Set(pubs.map(function (p) { return String(p.Kategori); }).filter(Boolean)));
    if (catEl) {
      catEl.innerHTML = '<option value="">Semua Kategori</option>' + cats.map(function (c) { return '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + '</option>'; }).join('');
    }

    async function downloadPubPdf(pdfId, title) {
      if (!pdfId) { showToast('PDF belum tersedia untuk publikasi ini.', 'error'); return; }
      try {
        showToast('Mengunduh dokumen PDF...', 'info');
        const dataUrl = await window.BpsApi.getFileDataUrl(pdfId);
        const resp = await fetch(dataUrl);
        const blob = await resp.blob();
        triggerBlobDownload(blob, String(title || 'Publikasi').replace(/[^a-zA-Z0-9_-]+/g, '_') + '.pdf');
        showToast('PDF berhasil diunduh.', 'success');
      } catch (e) {
        showToast('Gagal mengunduh PDF: ' + e.message, 'error');
      }
    }

    function render() {
      if (!grid) return;
      const q = (searchEl ? searchEl.value : '').toLowerCase().trim();
      const yr = yearEl ? yearEl.value : '';
      const cat = catEl ? catEl.value : '';
      const filtered = pubs.filter(function (p) {
        if (yr && String(p.Tahun) !== String(yr)) return false;
        if (cat && p.Kategori !== cat) return false;
        if (q && (String(p.Judul) + ' ' + String(p.Deskripsi)).toLowerCase().indexOf(q) === -1) return false;
        return true;
      });

      if (filtered.length === 0) {
        grid.innerHTML = '<div class="sm:col-span-2 lg:col-span-4 bg-surface rounded-lg border border-dashed border-outline p-10 text-center text-body-md text-on-surface-variant">Belum ada publikasi yang diterbitkan atau sesuai filter.</div>';
        return;
      }

      grid.innerHTML = filtered.map(function (p) {
        const cov = fileMap[p['Cover File ID']] || '';
        const imgHtml = cov
          ? '<img src="' + escapeHtml(cov) + '" alt="' + escapeHtml(p.Judul) + '" class="w-full h-56 object-cover">'
          : '<div class="w-full h-56 bg-surface-container-low flex items-center justify-center text-primary"><i data-lucide="book-open" class="w-12 h-12"></i></div>';
        return '<article class="bg-surface rounded-lg border border-outline-variant overflow-hidden shadow-sm flex flex-col justify-between">' +
          '<div>' + imgHtml +
            '<div class="p-5 flex flex-col gap-2">' +
              '<div class="flex justify-between text-label-md"><span class="px-2.5 py-0.5 rounded-full bg-surface-container-low text-on-primary-container">' + escapeHtml(p.Kategori) + '</span><span class="text-on-surface-variant tabular-nums">' + escapeHtml(p.Tahun) + '</span></div>' +
              '<h3 class="font-title text-title-md text-on-surface">' + escapeHtml(p.Judul) + '</h3>' +
              '<p class="text-body-md text-on-surface-variant">' + escapeHtml(p.Deskripsi) + '</p>' +
            '</div>' +
          '</div>' +
          '<footer class="px-5 pb-5 pt-3 border-t border-outline-variant flex gap-2">' +
            '<button type="button" class="pub-view-btn flex-1 px-3 py-2 rounded-md border border-outline-variant text-primary hover:bg-surface-container-low font-label text-label-md" data-id="' + escapeHtml(p.ID) + '">Detail</button>' +
            '<button type="button" class="pub-dl-btn flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-terracotta font-label text-label-md" data-pdf="' + escapeHtml(p['PDF File ID'] || '') + '" data-title="' + escapeHtml(p.Judul) + '"><i data-lucide="download" class="w-3.5 h-3.5"></i> PDF</button>' +
          '</footer>' +
        '</article>';
      }).join('');

      grid.querySelectorAll('.pub-view-btn').forEach(function (b) {
        b.addEventListener('click', function () {
          const item = pubs.find(function (x) { return String(x.ID) === b.dataset.id; });
          if (!item || !modal) return;
          document.getElementById('pub-modal-title').textContent = item.Judul;
          document.getElementById('pub-modal-meta').textContent = item.Kategori + ' • Tahun ' + item.Tahun;
          document.getElementById('pub-modal-desc').textContent = item.Deskripsi || '-';
          modal.classList.remove('hidden');
        });
      });
      grid.querySelectorAll('.pub-dl-btn').forEach(function (b) {
        b.addEventListener('click', function () { downloadPubPdf(b.dataset.pdf, b.dataset.title); });
      });
      refreshIcons();
    }

    document.getElementById('pub-modal-close')?.addEventListener('click', function () { modal?.classList.add('hidden'); });
    searchEl?.addEventListener('input', render);
    yearEl?.addEventListener('change', render);
    catEl?.addEventListener('change', render);
    render();
  }

  function initBeritaPage(portal, fileMap) {
    const news = (portal && portal.news) ? portal.news : [];
    const gallery = (portal && portal.gallery) ? portal.gallery : [];
    const searchEl = document.getElementById('news-search');
    const catEl = document.getElementById('news-cat');
    const dateEl = document.getElementById('news-date');
    const listGrid = document.getElementById('news-list-grid');
    const galGrid = document.getElementById('news-gallery-grid');
    const modal = document.getElementById('news-detail-modal');

    const cats = Array.from(new Set(news.map(function (n) { return String(n.Kategori); }).filter(Boolean)));
    if (catEl) {
      catEl.innerHTML = '<option value="">Semua Kategori</option>' + cats.map(function (c) { return '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + '</option>'; }).join('');
    }

    function render() {
      if (!listGrid) return;
      const q = (searchEl ? searchEl.value : '').toLowerCase().trim();
      const cat = catEl ? catEl.value : '';
      const dt = dateEl ? dateEl.value : '';

      const filtered = news.filter(function (n) {
        if (cat && n.Kategori !== cat) return false;
        if (dt && String(n.Tanggal).indexOf(dt) === -1) return false;
        if (q && (String(n.Judul) + ' ' + String(n.Ringkasan) + ' ' + String(n.Konten)).toLowerCase().indexOf(q) === -1) return false;
        return true;
      });

      if (filtered.length === 0) {
        listGrid.innerHTML = '<div class="md:col-span-3 bg-surface rounded-lg border border-dashed border-outline p-10 text-center text-body-md text-on-surface-variant">Belum ada berita atau kegiatan sesuai filter.</div>';
      } else {
        listGrid.innerHTML = filtered.map(function (n) {
          const img = fileMap[n['File ID']] || '';
          const imgHtml = img
            ? '<img src="' + escapeHtml(img) + '" alt="' + escapeHtml(n.Judul) + '" class="w-full h-52 object-cover">'
            : '<div class="w-full h-52 bg-surface-container-low flex items-center justify-center text-primary"><i data-lucide="newspaper" class="w-10 h-10"></i></div>';
          return '<article class="bg-surface rounded-lg border border-outline-variant overflow-hidden shadow-sm flex flex-col justify-between">' +
            '<div>' + imgHtml +
              '<div class="p-5 flex flex-col gap-2">' +
                '<div class="flex justify-between text-label-sm"><span class="px-2.5 py-0.5 rounded-full bg-surface-container-low text-on-primary-container">' + escapeHtml(n.Kategori) + '</span><span class="text-on-surface-variant tabular-nums">' + escapeHtml(n.Tanggal) + '</span></div>' +
                '<h3 class="font-title text-title-md text-on-surface">' + escapeHtml(n.Judul) + '</h3>' +
                '<p class="text-body-md text-on-surface-variant">' + escapeHtml(n.Ringkasan) + '</p>' +
              '</div>' +
            '</div>' +
            '<div class="px-5 pb-5"><button type="button" class="news-open-btn font-label text-label-lg text-primary inline-flex items-center gap-1 hover:underline" data-id="' + escapeHtml(n.ID) + '">Baca Selengkapnya <i data-lucide="arrow-right" class="w-4 h-4"></i></button></div>' +
          '</article>';
        }).join('');

        listGrid.querySelectorAll('.news-open-btn').forEach(function (b) {
          b.addEventListener('click', function () {
            const item = news.find(function (x) { return String(x.ID) === b.dataset.id; });
            if (!item || !modal) return;
            document.getElementById('news-modal-meta').textContent = item.Kategori + ' • ' + item.Tanggal;
            document.getElementById('news-modal-title').textContent = item.Judul;
            document.getElementById('news-modal-body').textContent = item.Konten || item.Ringkasan;
            modal.classList.remove('hidden');
          });
        });
      }

      if (galGrid) {
        if (gallery.length === 0) {
          galGrid.innerHTML = '<div class="sm:col-span-3 bg-surface-container rounded-lg border border-dashed border-outline p-8 text-center text-body-md text-on-surface-variant">Galeri dokumentasi kegiatan dapat diunggah melalui Dashboard Admin.</div>';
        } else {
          galGrid.innerHTML = gallery.map(function (g) {
            const img = fileMap[g['File ID']] || '';
            return '<article class="bg-surface rounded-lg border border-outline-variant overflow-hidden shadow-sm">' +
              (img ? '<img src="' + escapeHtml(img) + '" alt="' + escapeHtml(g.Judul) + '" class="w-full h-48 object-cover">' : '') +
              '<div class="p-4"><p class="font-label text-label-sm text-primary tabular-nums">' + escapeHtml(g['Tanggal Kegiatan'] || '') + '</p>' +
              '<h4 class="font-title text-title-md text-on-surface mt-0.5">' + escapeHtml(g.Judul) + '</h4>' +
              '<p class="text-body-md text-on-surface-variant">' + escapeHtml(g.Keterangan) + '</p></div>' +
            '</article>';
          }).join('');
        }
      }
      refreshIcons();
    }

    document.getElementById('news-modal-close')?.addEventListener('click', function () { modal?.classList.add('hidden'); });
    searchEl?.addEventListener('input', render);
    catEl?.addEventListener('change', render);
    dateEl?.addEventListener('change', render);
    render();
  }

  function initLayananPage(portal, fileMap) {
    const services = (portal && portal.services) ? portal.services : [];
    const grid = document.getElementById('services-detail-grid');
    if (grid && services.length > 0) {
      grid.innerHTML = services.map(function (sv) {
        const img = sv['File ID'] && fileMap[sv['File ID']] ? fileMap[sv['File ID']] : '';
        return '<article class="bg-surface rounded-lg border border-outline-variant overflow-hidden shadow-sm p-6 flex flex-col justify-between gap-4">' +
          '<div class="flex flex-col gap-3">' +
            (img ? '<img src="' + escapeHtml(img) + '" alt="' + escapeHtml(sv.Nama) + '" class="w-full h-40 object-cover rounded-md">' : '') +
            '<div class="w-11 h-11 rounded-md bg-surface-container-low text-on-primary-container flex items-center justify-center"><i data-lucide="' + escapeHtml(sv.Ikon || 'headset') + '" class="w-5 h-5"></i></div>' +
            '<h3 class="font-title text-title-lg text-on-surface">' + escapeHtml(sv.Nama) + '</h3>' +
            '<p class="text-body-md text-on-surface-variant">' + escapeHtml(sv.Deskripsi) + '</p>' +
            (sv.InfoPelayanan ? '<p class="text-label-md text-on-primary-container bg-surface-container-low p-3 rounded-md">' + escapeHtml(sv.InfoPelayanan) + '</p>' : '') +
          '</div>' +
          '<a href="' + escapeHtml(sv.Link || '../buku-tamu/BukuTamuDigital.html') + '" class="inline-flex items-center gap-2 font-label text-label-lg text-primary hover:underline">Ajukan / Catat Kunjungan <i data-lucide="arrow-right" class="w-4 h-4"></i></a>' +
        '</article>';
      }).join('');
      refreshIcons();
    }
  }

  function initKontakPage(portal) {
    if (!portal || !portal.settings) return;
    const s = portal.settings;
    const set = function (id, val, fb) { const el = document.getElementById(id); if (el) el.textContent = val || fb; };
    set('kontak-instansi', s.namaInstansi, 'Badan Pusat Statistik Kabupaten Kuantan Singingi');
    set('kontak-alamat', s.alamat, '[Alamat Resmi Kantor BPS Kab. Kuantan Singingi]');
    set('kontak-telepon', s.telepon, '[Nomor Telepon Resmi]');
    set('kontak-email', s.email, '[email@bps.go.id]');
    set('kontak-jam', s.jamLayanan, 'Senin–Jumat, 08.00–15.30 WIB');
  }
})();
