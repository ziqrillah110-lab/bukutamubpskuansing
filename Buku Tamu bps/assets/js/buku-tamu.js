/**
 * Logika Formulir Buku Tamu Digital — BPS Kabupaten Kuantan Singingi
 * Terhubung ke Google Apps Script & Google Sheets (Data Buku Tamu A-L).
 */
(function () {
  'use strict';

  const { refreshIcons, showToast, getJakartaNowParts, initMobileMenu, renderHeaderLogos, applyWebsiteSettingsToShell } = window.BpsShell;

  function genSubmissionId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'gb-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
  }

  function createSignaturePad(canvas, placeholderEl, undoBtn, clearBtn) {
    if (!canvas) {
      return {
        hasInk: function () { return false; },
        clear: function () {},
        toPngDataUrl: function () { return ''; },
        resize: function () {}
      };
    }

    const ctx = canvas.getContext('2d');
    const strokes = [];
    let activeStroke = null;
    let logicalW = 600;
    let logicalH = 176;

    function updateControls() {
      const empty = strokes.length === 0 && !activeStroke;
      if (placeholderEl) placeholderEl.classList.toggle('hidden', !empty);
      if (undoBtn) undoBtn.disabled = strokes.length === 0;
    }

    function drawStrokeList(targetCtx, w, h, lineScale) {
      const all = activeStroke ? strokes.concat([activeStroke]) : strokes;
      targetCtx.lineCap = 'round';
      targetCtx.lineJoin = 'round';
      targetCtx.strokeStyle = '#1E1B18';
      targetCtx.lineWidth = Math.max(2, 2.5 * (lineScale || 1));

      all.forEach(function (pts) {
        if (!pts || pts.length === 0) return;
        targetCtx.beginPath();
        if (pts.length === 1) {
          targetCtx.arc(pts[0].x * w, pts[0].y * h, targetCtx.lineWidth * 0.55, 0, Math.PI * 2);
          targetCtx.fillStyle = '#1E1B18';
          targetCtx.fill();
          return;
        }
        targetCtx.moveTo(pts[0].x * w, pts[0].y * h);
        for (var i = 1; i < pts.length; i++) {
          const prev = pts[i - 1];
          const curr = pts[i];
          const mx = ((prev.x + curr.x) * 0.5) * w;
          const my = ((prev.y + curr.y) * 0.5) * h;
          targetCtx.quadraticCurveTo(prev.x * w, prev.y * h, mx, my);
        }
        const last = pts[pts.length - 1];
        targetCtx.lineTo(last.x * w, last.y * h);
        targetCtx.stroke();
      });
    }

    function render() {
      if (!ctx) return;
      ctx.clearRect(0, 0, logicalW, logicalH);
      drawStrokeList(ctx, logicalW, logicalH, 1);
      updateControls();
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      logicalW = Math.max(280, Math.round(rect.width || 600));
      logicalH = Math.max(140, Math.round(rect.height || 176));
      canvas.width = logicalW * dpr;
      canvas.height = logicalH * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      render();
    }

    function pointFromEvent(ev) {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, rect.width || logicalW);
      const h = Math.max(1, rect.height || logicalH);
      const clientX = ev.clientX !== undefined ? ev.clientX : (ev.touches && ev.touches[0] ? ev.touches[0].clientX : 0);
      const clientY = ev.clientY !== undefined ? ev.clientY : (ev.touches && ev.touches[0] ? ev.touches[0].clientY : 0);
      return {
        x: Math.min(1, Math.max(0, (clientX - rect.left) / w)),
        y: Math.min(1, Math.max(0, (clientY - rect.top) / h))
      };
    }

    canvas.addEventListener('pointerdown', function (ev) {
      if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return;
      ev.preventDefault();
      if (typeof canvas.setPointerCapture === 'function') {
        try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
      }
      activeStroke = [pointFromEvent(ev)];
      render();
    });

    canvas.addEventListener('pointermove', function (ev) {
      if (!activeStroke) return;
      ev.preventDefault();
      activeStroke.push(pointFromEvent(ev));
      render();
    });

    function finishStroke() {
      if (!activeStroke) return;
      strokes.push(activeStroke);
      activeStroke = null;
      render();
    }

    canvas.addEventListener('pointerup', finishStroke);
    canvas.addEventListener('pointercancel', finishStroke);

    undoBtn?.addEventListener('click', function () {
      if (strokes.length > 0) {
        strokes.pop();
        render();
      }
    });

    clearBtn?.addEventListener('click', function () {
      strokes.length = 0;
      activeStroke = null;
      render();
    });

    window.addEventListener('resize', resize);
    resize();

    return {
      hasInk: function () {
        let totalPoints = 0;
        strokes.forEach(function (s) { totalPoints += s.length; });
        return strokes.length > 0 && totalPoints >= 2;
      },
      clear: function () {
        strokes.length = 0;
        activeStroke = null;
        render();
      },
      resize: resize,
      toPngDataUrl: function () {
        const exportW = Math.min(900, Math.max(520, logicalW));
        const exportH = Math.round((exportW * logicalH) / Math.max(1, logicalW));
        const outCanvas = document.createElement('canvas');
        outCanvas.width = exportW;
        outCanvas.height = exportH;
        const outCtx = outCanvas.getContext('2d');
        outCtx.fillStyle = '#FFFFFF';
        outCtx.fillRect(0, 0, exportW, exportH);
        drawStrokeList(outCtx, exportW, exportH, exportW / Math.max(1, logicalW));
        return outCanvas.toDataURL('image/png');
      },
      // Helper hook for automated verification without duplicating UI drawing logic
      drawSampleStroke: function () {
        strokes.push([
          { x: 0.2, y: 0.6 },
          { x: 0.35, y: 0.42 },
          { x: 0.5, y: 0.64 },
          { x: 0.72, y: 0.48 }
        ]);
        render();
      }
    };
  }

  document.addEventListener('DOMContentLoaded', async function () {
    refreshIcons();
    initMobileMenu();

    const dtEl = document.getElementById('auto-datetime');
    function syncClock() {
      const dt = getJakartaNowParts();
      if (dtEl) dtEl.textContent = dt.displayFull;
    }
    syncClock();
    setInterval(syncClock, 15000);

    // Load logos & website settings if backend configured
    if (window.BpsApi.isConfigured()) {
      try {
        const portal = await window.BpsApi.getPublicPortal();
        if (portal && portal.success) {
          applyWebsiteSettingsToShell(portal.settings);
          const logoIds = (portal.logos || []).map(function (l) { return l['File ID']; }).filter(Boolean);
          const fileMap = logoIds.length ? await window.BpsApi.getFilesBatch(logoIds) : {};
          renderHeaderLogos(portal.logos || [], fileMap);
        }
      } catch (e) {}
    }

    const form = document.getElementById('guestbook-form');
    const formCard = document.getElementById('guestbook-form-card');
    const successCard = document.getElementById('guestbook-success');
    const submitBtn = document.getElementById('gb-submit-btn');
    const submitText = document.getElementById('gb-submit-text');
    const sigWrapper = document.getElementById('gb-signature-wrapper');

    const signaturePad = createSignaturePad(
      document.getElementById('gb-signature-canvas'),
      document.getElementById('gb-signature-placeholder'),
      document.getElementById('gb-sig-undo'),
      document.getElementById('gb-sig-clear')
    );
    window.__bpsSignaturePad = signaturePad;

    let submissionId = genSubmissionId();
    let isSubmitting = false;

    form?.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (isSubmitting) return;

      const payload = {
        submissionId: submissionId,
        namaLengkap: document.getElementById('gb-nama').value.trim(),
        jenisKelamin: document.getElementById('gb-gender').value.trim(),
        instansi: document.getElementById('gb-instansi').value.trim(),
        nomorHp: document.getElementById('gb-hp').value.trim(),
        email: document.getElementById('gb-email').value.trim(),
        alamat: document.getElementById('gb-alamat').value.trim(),
        tujuanKunjungan: document.getElementById('gb-tujuan').value.trim(),
        keterangan: document.getElementById('gb-keterangan').value.trim()
      };

      const digits = payload.nomorHp.replace(/\D/g, '');
      if (payload.namaLengkap.length < 2) {
        showToast('Nama Lengkap wajib diisi (minimal 2 karakter).', 'error');
        return;
      }
      if (!payload.jenisKelamin) {
        showToast('Jenis Kelamin wajib dipilih.', 'error');
        return;
      }
      if (payload.instansi.length < 2) {
        showToast('Instansi / Organisasi wajib diisi.', 'error');
        return;
      }
      if (!/^[0-9+\-\s()]{8,25}$/.test(payload.nomorHp) || digits.length < 8 || digits.length > 16) {
        showToast('Nomor HP/WhatsApp tidak valid (8-16 digit angka).', 'error');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(payload.email)) {
        showToast('Format Email tidak valid.', 'error');
        return;
      }
      if (!payload.tujuanKunjungan) {
        showToast('Tujuan Kunjungan wajib dipilih.', 'error');
        return;
      }
      if (payload.keterangan.length < 3) {
        showToast('Keperluan atau Keterangan wajib diisi (min. 3 karakter).', 'error');
        return;
      }
      if (!signaturePad.hasInk()) {
        sigWrapper?.classList.add('border-error');
        showToast('Tanda Tangan Digital wajib diisi sebelum mengirim data.', 'error');
        return;
      }
      sigWrapper?.classList.remove('border-error');
      const signatureDataUrl = signaturePad.toPngDataUrl();
      if (!signatureDataUrl || signatureDataUrl.length > 700000) {
        showToast('Ukuran tanda tangan melebihi batas. Mohon hapus dan tanda tangani ulang.', 'error');
        return;
      }
      payload.signatureDataUrl = signatureDataUrl;

      isSubmitting = true;
      if (submitBtn) submitBtn.disabled = true;
      if (submitText) submitText.textContent = 'MENYIMPAN DATA...';

      try {
        const res = await window.BpsApi.submitGuestbook(payload);
        const rec = res && res.receipt ? res.receipt : null;
        if (!rec) throw new Error('Respon server tidak lengkap.');

        document.getElementById('res-reg-no').textContent = rec.nomorRegistrasi;
        document.getElementById('res-nama').textContent = rec.namaLengkap;
        document.getElementById('res-instansi').textContent = rec.instansi;
        document.getElementById('res-tujuan').textContent = rec.tujuanKunjungan;
        document.getElementById('res-waktu').textContent = rec.waktuLengkap || (rec.tanggal + ', ' + rec.jam);

        formCard?.classList.add('hidden');
        successCard?.classList.remove('hidden');
        successCard?.classList.add('flex');
        showToast(res.message || 'Data kunjungan berhasil disimpan ke Google Sheets.', 'success');
        submissionId = genSubmissionId();
        refreshIcons();
      } catch (err) {
        showToast(err.message || 'Gagal mengirim data kunjungan.', 'error');
      } finally {
        isSubmitting = false;
        if (submitBtn) submitBtn.disabled = false;
        if (submitText) submitText.textContent = 'KIRIM DATA KUNJUNGAN';
      }
    });

    document.getElementById('btn-new-entry')?.addEventListener('click', function () {
      form?.reset();
      signaturePad.clear();
      syncClock();
      submissionId = genSubmissionId();
      successCard?.classList.add('hidden');
      successCard?.classList.remove('flex');
      formCard?.classList.remove('hidden');
      requestAnimationFrame(function () { signaturePad.resize(); });
    });
  });
})();
