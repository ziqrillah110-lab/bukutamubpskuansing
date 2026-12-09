/**
 * Logika Halaman Beranda BPS Kabupaten Kuantan Singingi
 * Menghubungkan Hero Slider, Logo, Profil Singkat, Indikator Statistik,
 * Visualisasi Data, Publikasi, Berita, Layanan, dan Kontak ke Backend API.
 */
(function () {
  'use strict';

  const { escapeHtml, refreshIcons, showToast, initMobileMenu, renderHeaderLogos, applyWebsiteSettingsToShell, triggerBlobDownload } = window.BpsShell;

  document.addEventListener('DOMContentLoaded', async function () {
    refreshIcons();
    initMobileMenu();

    // Hero Slider Controller (supports dynamic slides + default Stitch 5-slide fallback)
    let slides = Array.from(document.querySelectorAll('.hero-slide'));
    let dots = Array.from(document.querySelectorAll('.hero-dot'));
    const captionEl = document.getElementById('hero-caption');
    let captions = [
      'Slide 1/5 — Tampak Depan Gedung Kantor (Siap Unggah Foto Resmi)',
      'Slide 2/5 — Ruang Pelayanan Statistik Terpadu',
      'Slide 3/5 — Aktivitas Pegawai BPS Kuantan Singingi',
      'Slide 4/5 — Kegiatan Survei dan Sensus Lapangan',
      'Slide 5/5 — Dokumentasi Kegiatan Resmi Kantor'
    ];
    let currentSlide = 0;
    let timer = null;

    function showSlide(index) {
      if (!slides.length) return;
      currentSlide = (index + slides.length) % slides.length;
      slides.forEach(function (s, i) {
        if (i === currentSlide) {
          s.classList.remove('opacity-0', 'pointer-events-none');
          s.classList.add('opacity-100');
        } else {
          s.classList.remove('opacity-100');
          s.classList.add('opacity-0', 'pointer-events-none');
        }
      });
      dots.forEach(function (d, i) {
        if (i === currentSlide) {
          d.classList.remove('w-2.5', 'bg-surface/45');
          d.classList.add('w-8', 'bg-surface');
        } else {
          d.classList.remove('w-8', 'bg-surface');
          d.classList.add('w-2.5', 'bg-surface/45');
        }
      });
      if (captionEl && captions[currentSlide]) {
        captionEl.textContent = captions[currentSlide];
      }
    }

    function resetTimer() {
      clearInterval(timer);
      if (slides.length > 1) {
        timer = setInterval(function () { showSlide(currentSlide + 1); }, 5000);
      }
    }

    document.getElementById('hero-prev')?.addEventListener('click', function () { showSlide(currentSlide - 1); resetTimer(); });
    document.getElementById('hero-next')?.addEventListener('click', function () { showSlide(currentSlide + 1); resetTimer(); });

    function bindDots() {
      dots.forEach(function (dot) {
        dot.addEventListener('click', function () {
          showSlide(Number(dot.dataset.dot));
          resetTimer();
        });
      });
    }
    bindDots();

    let touchStartX = 0;
    const heroEl = document.getElementById('hero-slider');
    heroEl?.addEventListener('touchstart', function (e) { touchStartX = e.changedTouches[0].screenX; }, { passive: true });
    heroEl?.addEventListener('touchend', function (e) {
      const diff = e.changedTouches[0].screenX - touchStartX;
      if (Math.abs(diff) > 40) {
        showSlide(diff > 0 ? currentSlide - 1 : currentSlide + 1);
        resetTimer();
      }
    }, { passive: true });
    resetTimer();

    // Visualization State (populated by Admin Data Statistik; shows empty/placeholder notice if none yet)
    let allStats = [];
    let activeCat = 'Kependudukan';
    const barArea = document.getElementById('bar-chart-area');
    const barSub = document.getElementById('bar-subtitle');
    const lineSub = document.getElementById('line-subtitle');
    const donutSub = document.getElementById('donut-subtitle');
    const yearSelect = document.getElementById('chart-year-filter');
    const donutLegend = document.getElementById('donut-legend');

    function renderVisualizations() {
      const yr = yearSelect ? yearSelect.value : '';
      const catStats = allStats.filter(function (s) {
        return s.Kategori === activeCat && (!yr || String(s.Tahun) === String(yr));
      });

      if (barSub) barSub.textContent = 'Distribusi ' + activeCat + (yr ? ' — ' + yr : '');
      if (lineSub) lineSub.textContent = 'Tren Tahunan ' + activeCat;
      if (donutSub) donutSub.textContent = 'Proporsi Sektor ' + activeCat;

      const colors = ['bg-deep-terracotta', 'bg-primary-terracotta', 'bg-soft-terracotta', 'bg-peach-terracotta', 'bg-primary-terracotta'];

      if (catStats.length === 0) {
        if (barArea) {
          barArea.innerHTML = '<div class="w-full h-full flex items-center justify-center text-label-md text-on-surface-variant text-center px-4">Belum ada data statistik resmi untuk kategori ' + escapeHtml(activeCat) + '. Silakan kelola melalui Dashboard Admin.</div>';
        }
        const dotsGroup = document.getElementById('line-chart-dots');
        const linePath = document.getElementById('line-chart-path');
        if (dotsGroup) dotsGroup.innerHTML = '';
        if (linePath) linePath.setAttribute('points', '');
        if (donutLegend) {
          donutLegend.innerHTML = '<li class="text-on-surface-variant text-label-md">Menunggu data admin</li>';
        }
        return;
      }

      const top5 = catStats.slice(0, 5);
      const numVals = top5.map(function (s) {
        const n = parseFloat(String(s.Nilai).replace(/[^0-9.,-]/g, '').replace(',', '.'));
        return isNaN(n) ? 0 : Math.max(0, n);
      });
      const maxVal = Math.max.apply(null, numVals.concat([1]));

      if (barArea) {
        barArea.innerHTML = top5.map(function (item, idx) {
          const pct = Math.max(12, Math.round((numVals[idx] / maxVal) * 100));
          const shortLbl = String(item.Kelompok || item.Indikator || ('Data ' + (idx + 1))).slice(0, 10);
          return '<div class="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group">' +
            '<span class="font-label text-label-sm text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">' + escapeHtml(item.Nilai) + '</span>' +
            '<div class="w-full max-w-[36px] ' + colors[idx % colors.length] + ' rounded-t-md transition-all duration-300" style="height:' + pct + '%" title="' + escapeHtml(item.Indikator + ': ' + item.Nilai + ' ' + (item.Satuan || '')) + '"></div>' +
            '<span class="font-label text-label-sm text-on-surface-variant truncate max-w-[54px]" title="' + escapeHtml(item.Indikator) + '">' + escapeHtml(shortLbl) + '</span>' +
          '</div>';
        }).join('');
      }

      // Line chart across years for selected category
      const byYear = {};
      allStats.filter(function (s) { return s.Kategori === activeCat; }).forEach(function (s) {
        const n = parseFloat(String(s.Nilai).replace(/[^0-9.,-]/g, '').replace(',', '.'));
        if (!isNaN(n)) byYear[s.Tahun] = (byYear[s.Tahun] || 0) + n;
      });
      const yearsSorted = Object.keys(byYear).sort().slice(-5);
      const linePath = document.getElementById('line-chart-path');
      const dotsGroup = document.getElementById('line-chart-dots');
      const lineYearsRow = document.getElementById('line-years-row');

      if (yearsSorted.length > 0 && linePath && dotsGroup) {
        const yVals = yearsSorted.map(function (y) { return byYear[y]; });
        const maxY = Math.max.apply(null, yVals.concat([1]));
        const coords = yearsSorted.map(function (y, i) {
          const x = yearsSorted.length === 1 ? 160 : 35 + Math.round((i / (yearsSorted.length - 1)) * 255);
          const cy = 145 - Math.round((byYear[y] / maxY) * 100);
          return [x, cy];
        });
        linePath.setAttribute('points', coords.map(function (p) { return p[0] + ',' + p[1]; }).join(' '));
        dotsGroup.innerHTML = coords.map(function (p) {
          return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4.5" stroke="#FFFFFF" stroke-width="2" />';
        }).join('');
        if (lineYearsRow) {
          lineYearsRow.innerHTML = yearsSorted.map(function (y) { return '<span>' + escapeHtml(y) + '</span>'; }).join('');
        }
      }

      // Donut legend from top 3 items
      if (donutLegend) {
        const top3 = top5.slice(0, 3);
        const sum3 = top3.reduce(function (acc, _, idx) { return acc + (numVals[idx] || 0); }, 0) || 1;
        const swatches = ['bg-deep-terracotta', 'bg-soft-terracotta', 'bg-light-terracotta'];
        donutLegend.innerHTML = top3.map(function (it, idx) {
          const pct = Math.round(((numVals[idx] || 0) / sum3) * 100);
          return '<li class="flex items-center gap-2"><span class="w-3 h-3 rounded-sm ' + swatches[idx] + ' shrink-0"></span><span>' + escapeHtml(it.Indikator.slice(0, 18)) + ' (' + pct + '%)</span></li>';
        }).join('');
      }
    }

    document.querySelectorAll('.viz-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('.viz-tab').forEach(function (t) {
          t.setAttribute('aria-selected', 'false');
          t.classList.remove('bg-primary', 'text-on-primary');
          t.classList.add('text-on-surface');
        });
        btn.setAttribute('aria-selected', 'true');
        btn.classList.add('bg-primary', 'text-on-primary');
        btn.classList.remove('text-on-surface');
        activeCat = btn.dataset.cat;
        renderVisualizations();
      });
    });
    yearSelect?.addEventListener('change', renderVisualizations);

    // Modals
    const pubModal = document.getElementById('pub-modal');
    const newsModal = document.getElementById('news-modal');
    document.getElementById('pub-modal-close')?.addEventListener('click', function () { pubModal?.classList.add('hidden'); });
    document.getElementById('pub-modal-ok')?.addEventListener('click', function () { pubModal?.classList.add('hidden'); });
    document.getElementById('news-modal-close')?.addEventListener('click', function () { newsModal?.classList.add('hidden'); });
    document.getElementById('news-modal-ok')?.addEventListener('click', function () { newsModal?.classList.add('hidden'); });

    async function handlePdfDownload(pdfFileId, title) {
      if (!pdfFileId) {
        showToast('File PDF publikasi belum diunggah oleh Admin.', 'error');
        return;
      }
      try {
        showToast('Menyiapkan unduhan PDF...', 'info');
        const res = await window.BpsApi.getFileDataUrl(pdfFileId);
        if (!res) throw new Error('File PDF tidak ditemukan.');
        const fetched = await fetch(res);
        const blob = await fetched.blob();
        const safe = String(title || 'Publikasi_BPS_Kuansing').replace(/[^a-zA-Z0-9_-]+/g, '_');
        triggerBlobDownload(blob, safe + '.pdf');
        showToast('PDF berhasil diunduh.', 'success');
      } catch (err) {
        showToast('Gagal mengunduh PDF: ' + err.message, 'error');
      }
    }

    // Load real data from Backend API
    if (!window.BpsApi.isConfigured()) {
      renderVisualizations();
      return;
    }

    try {
      const portal = await window.BpsApi.getPublicPortal();
      if (!portal || !portal.success) return;

      applyWebsiteSettingsToShell(portal.settings);

      // Collect file IDs to hydrate in one batch
      const fileIds = [];
      (portal.logos || []).forEach(function (l) { if (l['File ID']) fileIds.push(l['File ID']); });
      (portal.heroSlides || []).forEach(function (s) { if (s['File ID']) fileIds.push(s['File ID']); });
      (portal.publications || []).slice(0, 4).forEach(function (p) { if (p['Cover File ID']) fileIds.push(p['Cover File ID']); });
      (portal.news || []).slice(0, 4).forEach(function (n) { if (n['File ID']) fileIds.push(n['File ID']); });
      if (portal.profile && portal.profile.fotoKantorFileId) fileIds.push(portal.profile.fotoKantorFileId);

      const fileMap = fileIds.length ? await window.BpsApi.getFilesBatch(fileIds) : {};
      renderHeaderLogos(portal.logos || [], fileMap);

      // Hydrate Hero Text Settings
      if (portal.settings) {
        if (portal.settings.heroBadge && document.getElementById('hero-badge-text')) {
          document.getElementById('hero-badge-text').textContent = portal.settings.heroBadge;
        }
        if (portal.settings.heroTitle && document.getElementById('hero-title-text')) {
          document.getElementById('hero-title-text').textContent = portal.settings.heroTitle;
        }
        if (portal.settings.heroSubtitle && document.getElementById('hero-subtitle-text')) {
          document.getElementById('hero-subtitle-text').textContent = portal.settings.heroSubtitle;
        }
      }

      // Hydrate Hero Slider if admin has uploaded slides
      const activeSlides = (portal.heroSlides || []).filter(function (s) { return fileMap[s['File ID']]; });
      if (activeSlides.length > 0) {
        const slidesHost = document.getElementById('hero-slides-host');
        const dotsHost = document.getElementById('hero-dots-host');
        if (slidesHost && dotsHost) {
          slidesHost.innerHTML = activeSlides.map(function (s, idx) {
            const mediaSrc = String(fileMap[s['File ID']] || '');
            const isVideo = mediaSrc.indexOf('data:video/') === 0;
            const mediaTag = isVideo
              ? '<video src="' + escapeHtml(mediaSrc) + '" autoplay muted loop playsinline class="w-full h-full object-cover object-center"></video>'
              : '<img src="' + escapeHtml(mediaSrc) + '" alt="' + escapeHtml(s.Judul) + '" class="w-full h-full object-cover object-center">';
            return '<div class="hero-slide absolute inset-0 ' + (idx === 0 ? 'opacity-100' : 'opacity-0 pointer-events-none') + '" data-slide="' + idx + '">' +
              mediaTag +
            '</div>';
          }).join('');
          dotsHost.innerHTML = activeSlides.map(function (s, idx) {
            return '<button type="button" class="hero-dot ' + (idx === 0 ? 'w-8 h-2.5 bg-surface' : 'w-2.5 h-2.5 bg-surface/45 hover:bg-surface/75') + ' rounded-full transition-all" data-dot="' + idx + '" aria-label="Slide ' + (idx + 1) + '"></button>';
          }).join('');
          captions = activeSlides.map(function (s, idx) {
            return 'Slide ' + (idx + 1) + '/' + activeSlides.length + ' — ' + s.Judul + (s.Subjudul ? ' (' + s.Subjudul + ')' : '');
          });
          slides = Array.from(document.querySelectorAll('.hero-slide'));
          dots = Array.from(document.querySelectorAll('.hero-dot'));
          bindDots();
          showSlide(0);
          resetTimer();
        }
      }

      // Hydrate Profil Singkat
      if (portal.profile) {
        const profImg = document.getElementById('profil-kantor-img');
        if (profImg && portal.profile.fotoKantorFileId && fileMap[portal.profile.fotoKantorFileId]) {
          profImg.src = fileMap[portal.profile.fotoKantorFileId];
        }
        if (portal.profile.sejarah && document.getElementById('profil-sejarah-text')) {
          document.getElementById('profil-sejarah-text').textContent = portal.profile.sejarah;
        }
        if (portal.profile.tugas && document.getElementById('profil-tugas-text')) {
          document.getElementById('profil-tugas-text').textContent = portal.profile.tugas;
        }
        if (portal.profile.fungsi && document.getElementById('profil-fungsi-text')) {
          document.getElementById('profil-fungsi-text').textContent = portal.profile.fungsi;
        }
      }

      // Hydrate Indikator Statistik & Visualisasi
      allStats = portal.statistics || [];
      const years = Array.from(new Set(allStats.map(function (s) { return String(s.Tahun); }).filter(Boolean))).sort().reverse();
      if (yearSelect && years.length > 0) {
        yearSelect.innerHTML = years.map(function (y) { return '<option value="' + escapeHtml(y) + '">' + escapeHtml(y) + '</option>'; }).join('');
      }
      const statCardsHost = document.getElementById('indikator-cards-grid');
      if (statCardsHost && allStats.length > 0) {
        const latest4 = allStats.slice(0, 4);
        const icons = ['users', 'map', 'landmark', 'home'];
        statCardsHost.innerHTML = latest4.map(function (st, idx) {
          return '<article class="h-full bg-surface rounded-lg border border-outline-variant p-6 shadow-sm flex flex-col justify-between gap-4">' +
            '<header class="flex items-start justify-between gap-3">' +
              '<div><h3 class="font-title text-title-md text-on-surface">' + escapeHtml(st.Indikator) + '</h3>' +
              '<p class="font-label text-label-md text-on-surface-variant">Tahun Data: ' + escapeHtml(st.Tahun) + '</p></div>' +
              '<div class="w-11 h-11 rounded-md bg-surface-container-low text-primary flex items-center justify-center shrink-0"><i data-lucide="' + icons[idx % 4] + '" class="w-5 h-5"></i></div>' +
            '</header>' +
            '<div><p class="font-headline text-headline-lg text-on-surface tabular-nums">' + escapeHtml(st.Nilai) + (st.Satuan ? ' ' + escapeHtml(st.Satuan) : '') + '</p>' +
            '<p class="font-label text-label-md text-on-surface-variant mt-1">Sumber: ' + escapeHtml(st.Sumber || 'BPS Kab. Kuantan Singingi') + '</p></div>' +
          '</article>';
        }).join('');
      }
      renderVisualizations();

      // Hydrate Publikasi Terbaru
      const pubs = (portal.publications || []).slice(0, 4);
      const pubGrid = document.getElementById('publikasi-grid');
      if (pubGrid && pubs.length > 0) {
        pubGrid.innerHTML = pubs.map(function (p) {
          const cover = fileMap[p['Cover File ID']] || '';
          const imgHtml = cover
            ? '<img src="' + escapeHtml(cover) + '" alt="' + escapeHtml(p.Judul) + '" class="w-full h-56 object-cover">'
            : '<div class="w-full h-56 bg-surface-container-low flex items-center justify-center text-primary"><i data-lucide="book-open" class="w-12 h-12"></i></div>';
          return '<article class="h-full bg-surface rounded-lg border border-outline-variant overflow-hidden shadow-sm flex flex-col justify-between">' +
            '<div>' + imgHtml +
              '<div class="p-5 flex flex-col gap-2.5">' +
                '<div class="flex items-center justify-between gap-2">' +
                  '<span class="font-label text-label-md px-2.5 py-0.5 rounded-full bg-surface-container-low text-on-primary-container">' + escapeHtml(p.Kategori) + '</span>' +
                  '<span class="font-label text-label-md text-on-surface-variant tabular-nums">' + escapeHtml(p.Tahun) + '</span>' +
                '</div>' +
                '<h3 class="font-title text-title-md text-on-surface">' + escapeHtml(p.Judul) + '</h3>' +
                '<p class="text-body-md text-on-surface-variant">' + escapeHtml(p.Deskripsi) + '</p>' +
              '</div>' +
            '</div>' +
            '<footer class="px-5 pb-5 pt-3 border-t border-outline-variant flex items-center gap-2">' +
              '<button type="button" class="pub-detail-dyn flex-1 px-3 py-2 rounded-md border border-outline-variant text-primary hover:bg-surface-container-low font-label text-label-md transition-colors" data-id="' + escapeHtml(p.ID) + '">Lihat Detail</button>' +
              '<button type="button" class="pub-pdf-dyn flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-terracotta font-label text-label-md transition-colors" data-pdf="' + escapeHtml(p['PDF File ID'] || '') + '" data-title="' + escapeHtml(p.Judul) + '">' +
                '<i data-lucide="download" class="w-3.5 h-3.5"></i> Download PDF' +
              '</button>' +
            '</footer>' +
          '</article>';
        }).join('');

        pubGrid.querySelectorAll('.pub-detail-dyn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const p = pubs.find(function (x) { return String(x.ID) === btn.dataset.id; });
            if (!p) return;
            document.getElementById('pub-modal-title').textContent = p.Judul;
            document.getElementById('pub-modal-body').textContent = p.Deskripsi || 'Publikasi resmi BPS Kabupaten Kuantan Singingi.';
            pubModal?.classList.remove('hidden');
          });
        });
        pubGrid.querySelectorAll('.pub-pdf-dyn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            handlePdfDownload(btn.dataset.pdf, btn.dataset.title);
          });
        });
      }

      // Hydrate Berita & Kegiatan
      const newsList = (portal.news || []).slice(0, 4);
      const newsGrid = document.getElementById('berita-grid');
      if (newsGrid && newsList.length > 0) {
        const feat = newsList[0];
        const featImg = fileMap[feat['File ID']] || '';
        const featImgHtml = featImg
          ? '<img src="' + escapeHtml(featImg) + '" alt="' + escapeHtml(feat.Judul) + '" class="w-full h-72 object-cover">'
          : '<div class="w-full h-72 bg-surface-container-low flex items-center justify-center text-primary"><i data-lucide="newspaper" class="w-14 h-14"></i></div>';

        const restHtml = newsList.slice(1).map(function (n) {
          const thumb = fileMap[n['File ID']] || '';
          const thumbHtml = thumb
            ? '<img src="' + escapeHtml(thumb) + '" alt="' + escapeHtml(n.Judul) + '" class="w-28 h-24 rounded-md object-cover shrink-0">'
            : '<div class="w-28 h-24 rounded-md bg-surface-container-low flex items-center justify-center text-primary shrink-0"><i data-lucide="newspaper" class="w-7 h-7"></i></div>';
          return '<article class="bg-surface rounded-lg border border-outline-variant p-4 shadow-sm flex gap-4 items-center hover:border-light-terracotta transition-colors">' +
            thumbHtml +
            '<div class="flex flex-col gap-1.5">' +
              '<div class="flex items-center gap-2"><span class="font-label text-label-sm px-2 py-0.5 rounded-full bg-surface-container-low text-on-primary-container">' + escapeHtml(n.Kategori) + '</span><span class="font-label text-label-sm text-on-surface-variant tabular-nums">' + escapeHtml(n.Tanggal) + '</span></div>' +
              '<h3 class="font-title text-title-md text-on-surface leading-snug">' + escapeHtml(n.Judul) + '</h3>' +
              '<button type="button" class="news-read-dyn text-left font-label text-label-md text-primary inline-flex items-center gap-1" data-id="' + escapeHtml(n.ID) + '">Baca Selengkapnya <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i></button>' +
            '</div>' +
          '</article>';
        }).join('');

        newsGrid.innerHTML =
          '<article class="lg:col-span-7 bg-surface rounded-lg border border-outline-variant overflow-hidden shadow-sm flex flex-col">' +
            featImgHtml +
            '<div class="p-6 flex-1 flex flex-col justify-between gap-4">' +
              '<div class="flex flex-col gap-3">' +
                '<div class="flex items-center gap-3"><span class="font-label text-label-md px-2.5 py-0.5 rounded-full bg-surface-container-low text-on-primary-container">' + escapeHtml(feat.Kategori) + '</span><span class="font-label text-label-md text-on-surface-variant tabular-nums">' + escapeHtml(feat.Tanggal) + '</span></div>' +
                '<h3 class="font-headline text-headline-md text-on-surface">' + escapeHtml(feat.Judul) + '</h3>' +
                '<p class="text-body-md text-on-surface-variant">' + escapeHtml(feat.Ringkasan) + '</p>' +
              '</div>' +
              '<div><button type="button" class="news-read-dyn inline-flex items-center gap-2 text-primary font-label text-label-lg hover:underline" data-id="' + escapeHtml(feat.ID) + '"><span>Baca Selengkapnya</span><i data-lucide="arrow-right" class="w-4 h-4"></i></button></div>' +
            '</div>' +
          '</article>' +
          '<div class="lg:col-span-5 flex flex-col gap-4 justify-between">' + (restHtml || '<div class="p-6 rounded-lg bg-surface-container border border-outline-variant text-body-md text-on-surface-variant">Berita lainnya dapat ditambahkan melalui Dashboard Admin.</div>') + '</div>';

        newsGrid.querySelectorAll('.news-read-dyn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const item = newsList.find(function (x) { return String(x.ID) === btn.dataset.id; });
            if (!item) return;
            document.getElementById('news-modal-title').textContent = item.Judul;
            document.getElementById('news-modal-meta').textContent = item.Kategori + ' • ' + item.Tanggal;
            document.getElementById('news-modal-body').textContent = item.Konten || item.Ringkasan;
            newsModal?.classList.remove('hidden');
          });
        });
      }

      // Hydrate Layanan
      const services = portal.services || [];
      const servicesGrid = document.getElementById('layanan-grid');
      if (servicesGrid && services.length > 0) {
        servicesGrid.innerHTML = services.map(function (sv) {
          const href = sv.Link || '../layanan/Layanan.html';
          return '<article class="h-full bg-surface rounded-lg border border-outline-variant p-6 shadow-sm flex flex-col justify-between gap-4">' +
            '<div class="flex flex-col gap-3">' +
              '<div class="w-11 h-11 rounded-md bg-surface-container-low text-on-primary-container flex items-center justify-center"><i data-lucide="' + escapeHtml(sv.Ikon || 'headset') + '" class="w-5 h-5"></i></div>' +
              '<h3 class="font-title text-title-md text-on-surface">' + escapeHtml(sv.Nama) + '</h3>' +
              '<p class="text-body-md text-on-surface-variant">' + escapeHtml(sv.Deskripsi) + '</p>' +
            '</div>' +
            '<a href="' + escapeHtml(href) + '" class="font-label text-label-lg text-primary inline-flex items-center gap-1">Selengkapnya <i data-lucide="arrow-right" class="w-4 h-4"></i></a>' +
          '</article>';
        }).join('');
      }

      refreshIcons();
    } catch (err) {
      // Keep clean design structure if API isn't configured or unreachable
      renderVisualizations();
      refreshIcons();
    }
  });
})();
