'use strict';

(() => {
  const P = globalThis.FaviconForgePackager;
  const el = id => document.getElementById(id);
  const langStorageKey = 'favicon-forge.language';
  const designStorageKey = 'favicon-forge.design.v1';
  const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
  const ACCEPTED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/gif']);

  const language = el('language');
  const dialog = document.querySelector('dialog');
  const toast = el('toast');
  const toastText = el('toastText');
  const toastUndo = el('toastUndo');

  let toastTimer = 0;
  let undoCallback = null;
  let busy = false;
  let uploadedImage = null;
  let uploadedMeta = null; // { name, width, height, objectUrl }
  let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
  try { choice ||= matchLanguage(localStorage.getItem(langStorageKey)); } catch {}

  let design = loadDesign();
  const sharedHashDesign = P.decodePresetHash(location.hash);
  const loadedFromHash = Boolean(sharedHashDesign);
  if (sharedHashDesign) design = sharedHashDesign;

  // Expose busy state so site.js avoids reloading while packing ZIP
  window.__faviconForgeBusy = () => busy;

  // Global error escape hatch (no dead screen)
  function showFatalBanner() {
    showToast('Unexpected error. Reload or click Reset.', 5000);
  }
  window.addEventListener('error', () => { showFatalBanner(); });
  window.addEventListener('unhandledrejection', () => { showFatalBanner(); });

  function loadDesign() {
    try {
      const raw = localStorage.getItem(designStorageKey);
      if (!raw) return P.sanitizeDesign(P.DEFAULT_DESIGN);
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return P.sanitizeDesign(P.DEFAULT_DESIGN);
      return P.sanitizeDesign(parsed.data || parsed);
    } catch {
      return P.sanitizeDesign(P.DEFAULT_DESIGN);
    }
  }

  function saveDesign() {
    try {
      const persist = Object.assign({}, design, { mode: 'text' });
      localStorage.setItem(designStorageKey, JSON.stringify({ schemaVersion: 1, data: persist }));
    } catch {}
  }

  function currentLang() {
    return choice || detectLanguage(navigator.languages, navigator.language);
  }

  function tr(key) {
    const code = currentLang();
    return messages[code]?.[key] ?? messages.en[key] ?? key;
  }

  function showToast(message, durationMs = 1800, onUndo = null) {
    if (!toast) return;
    clearTimeout(toastTimer);
    toastText.textContent = String(message ?? '');
    undoCallback = typeof onUndo === 'function' ? onUndo : null;
    if (undoCallback) {
      toastUndo.textContent = tr('undo');
      toastUndo.hidden = false;
    } else {
      toastUndo.hidden = true;
    }
    if (typeof toast.showPopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
      try { toast.showPopover(); } catch {}
    }
    toast.classList.add('show');
    toastTimer = setTimeout(hideToast, durationMs);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    undoCallback = null;
    toastUndo.hidden = true;
    toast.classList.remove('show');
    if (typeof toast.hidePopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    }
  }

  toastUndo.addEventListener('click', () => {
    const fn = undoCallback;
    hideToast();
    if (fn) fn();
  });

  // Populate language dropdown
  el('version').textContent = RELEASE;
  language.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));

  function translate() {
    const code = currentLang();
    const t = messages[code];
    document.documentElement.lang = code;
    document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
    document.title = t.appTitle;
    language.options[0].textContent = t.auto;
    language.value = choice || 'auto';
    for (const id of ['language', 'help', 'close']) {
      const node = el(id);
      if (node) node.setAttribute('aria-label', t[id]);
    }
    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (Object.hasOwn(t, key)) node.textContent = t[key];
    }
    const dirLink = el('directory');
    if (dirLink && t.directoryAria) dirLink.setAttribute('aria-label', t.directoryAria);
    const fb = el('feedback');
    if (fb) {
      const ver = typeof RELEASE === 'string' ? RELEASE : '';
      const params = new URLSearchParams({ app: 'favicon-forge', v: ver, lang: code });
      fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
    }
    if (!toastUndo.hidden) toastUndo.textContent = t.undo;
    updateSnippetPreview();
  }

  language.onchange = () => {
    choice = matchLanguage(language.value);
    try {
      if (choice) localStorage.setItem(langStorageKey, choice);
      else localStorage.removeItem(langStorageKey);
    } catch {}
    if (location.protocol !== 'file:') {
      try {
        const url = new URL(location.href);
        url.searchParams.delete('lang');
        history.replaceState(null, '', url);
      } catch {}
    }
    translate();
  };

  window.addEventListener('languagechange', () => { if (!choice) translate(); });

  // Build palette swatches
  const presetStrip = el('presetStrip');
  const swatchButtons = [];
  for (const p of P.PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch-btn';
    btn.style.background = p.bg;
    btn.style.color = p.fg;
    btn.textContent = 'A';
    btn.setAttribute('aria-label', p.label);
    btn.title = p.label;
    btn.dataset.preset = p.id;
    btn.addEventListener('click', () => {
      design.bg = p.bg;
      design.bg2 = p.bg2;
      design.fg = p.fg;
      syncControlsFromDesign();
      saveDesign();
      renderAll();
    });
    presetStrip.appendChild(btn);
    swatchButtons.push({ btn, preset: p });
  }

  // Offscreen master canvases
  function createCanvas(size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  }

  const masterStd = createCanvas(512);
  const masterApple = createCanvas(512);
  const masterMask = createCanvas(512);

  function drawCanvasTo(src, targetId, targetSize) {
    const target = el(targetId);
    if (!target) return;
    if (target.width !== targetSize) target.width = targetSize;
    if (target.height !== targetSize) target.height = targetSize;
    const scaled = P.downscaleCanvas(src, targetSize, createCanvas);
    const ctx = target.getContext('2d');
    ctx.clearRect(0, 0, targetSize, targetSize);
    ctx.drawImage(scaled, 0, 0, targetSize, targetSize);
  }

  function updateSnippetPreview() {
    el('snippetCode').textContent = P.buildSnippet(design);
    const title = design.appName || 'My App';
    el('tabTitleLight').textContent = title;
    el('tabTitleDark').textContent = title;
    el('iosCaption').textContent = title;
    el('androidCaption').textContent = title;
  }

  function renderAll() {
    const img = design.mode === 'image' ? uploadedImage : null;
    P.renderMaster(masterStd, design, img, 'standard');
    P.renderMaster(masterApple, design, img, 'apple');
    P.renderMaster(masterMask, design, img, 'maskable');

    drawCanvasTo(masterStd, 'previewTabLight', 16);
    drawCanvasTo(masterStd, 'previewTabDark', 16);
    drawCanvasTo(masterApple, 'previewIos', 120);
    drawCanvasTo(masterMask, 'previewAndroid', 120);
    drawCanvasTo(masterStd, 'preview16', 16);
    drawCanvasTo(masterStd, 'preview32', 32);
    drawCanvasTo(masterStd, 'preview48', 48);
    drawCanvasTo(masterStd, 'preview64', 64);

    updateSnippetPreview();
  }

  function syncControlsFromDesign() {
    const isText = design.mode !== 'image';
    el('modeText').classList.toggle('active', isText);
    el('modeText').setAttribute('aria-selected', String(isText));
    el('modeImage').classList.toggle('active', !isText);
    el('modeImage').setAttribute('aria-selected', String(!isText));
    el('panelText').hidden = !isText;
    el('panelImage').hidden = isText;

    el('glyphInput').value = design.text;
    el('fontSelect').value = design.font;
    el('bgColor').value = design.bg;
    el('bgHex').textContent = design.bg;
    el('fgColor').value = design.fg;
    el('fgHex').textContent = design.fg;
    el('bg2Color').value = design.bg2;
    el('bg2Hex').textContent = design.bg2;

    const isGrad = design.bgStyle === 'gradient';
    el('styleSolid').classList.toggle('active', !isGrad);
    el('styleGradient').classList.toggle('active', isGrad);
    el('bg2Wrap').hidden = !isGrad;

    el('textScale').value = String(design.textScale);
    el('textScaleVal').textContent = design.textScale + '%';

    el('fitContain').classList.toggle('active', design.fit !== 'cover');
    el('fitCover').classList.toggle('active', design.fit === 'cover');
    el('imgScale').value = String(design.imgScale);
    el('imgScaleVal').textContent = design.imgScale + '%';
    el('imgBgColor').value = design.imgBg;
    el('imgBgHex').textContent = design.imgBg;
    el('imgTransparent').checked = design.imgTransparent;

    el('radiusRange').value = String(design.radius);
    el('radiusVal').textContent = design.radius + '%';
    el('shapeSquare').classList.toggle('active', design.radius <= 4);
    el('shapeRounded').classList.toggle('active', design.radius >= 16 && design.radius <= 30);
    el('shapeCircle').classList.toggle('active', design.radius >= 48);

    el('appNameInput').value = design.appName;
    el('appleOpaque').checked = design.appleOpaque;

    for (const { btn, preset } of swatchButtons) {
      btn.classList.toggle('active', preset.bg === design.bg && preset.fg === design.fg);
    }

    const hasImg = Boolean(uploadedImage && uploadedMeta);
    el('dropEmpty').hidden = hasImg;
    el('dropLoaded').hidden = !hasImg;
    if (hasImg) {
      el('uploadThumb').src = uploadedMeta.objectUrl;
      el('uploadName').textContent = uploadedMeta.name;
      el('uploadDims').textContent = uploadedMeta.width + ' × ' + uploadedMeta.height;
    }
  }

  // Mode switching
  el('modeText').addEventListener('click', () => {
    design.mode = 'text';
    syncControlsFromDesign();
    renderAll();
  });
  el('modeImage').addEventListener('click', () => {
    design.mode = 'image';
    syncControlsFromDesign();
    renderAll();
  });

  // Text designer controls
  el('glyphInput').addEventListener('input', e => {
    const cleaned = [...e.target.value.replace(/[\x00-\x1f\x7f]/g, '')].slice(0, 3).join('');
    design.text = cleaned.trim() || 'F';
    renderAll();
    saveDesign();
  });
  el('fontSelect').addEventListener('change', e => {
    design.font = Object.hasOwn(P.FONTS, e.target.value) ? e.target.value : 'sans';
    saveDesign();
    renderAll();
  });
  el('bgColor').addEventListener('input', e => {
    design.bg = P.validHex(e.target.value, design.bg);
    el('bgHex').textContent = design.bg;
    saveDesign();
    syncControlsFromDesign();
    renderAll();
  });
  el('fgColor').addEventListener('input', e => {
    design.fg = P.validHex(e.target.value, design.fg);
    el('fgHex').textContent = design.fg;
    saveDesign();
    syncControlsFromDesign();
    renderAll();
  });
  el('bg2Color').addEventListener('input', e => {
    design.bg2 = P.validHex(e.target.value, design.bg2);
    el('bg2Hex').textContent = design.bg2;
    saveDesign();
    renderAll();
  });
  el('swapColors').addEventListener('click', () => {
    const prevBg = design.bg;
    design.bg = design.fg;
    design.fg = prevBg;
    design.bg2 = P.darkenHex(design.bg, 0.24);
    syncControlsFromDesign();
    saveDesign();
    renderAll();
  });
  el('styleSolid').addEventListener('click', () => {
    design.bgStyle = 'solid';
    syncControlsFromDesign();
    saveDesign();
    renderAll();
  });
  el('styleGradient').addEventListener('click', () => {
    design.bgStyle = 'gradient';
    syncControlsFromDesign();
    saveDesign();
    renderAll();
  });
  el('textScale').addEventListener('input', e => {
    design.textScale = Number(e.target.value);
    el('textScaleVal').textContent = design.textScale + '%';
    saveDesign();
    renderAll();
  });

  // Shared corner radius controls
  function setRadius(val) {
    design.radius = Math.max(0, Math.min(50, Math.round(val)));
    syncControlsFromDesign();
    saveDesign();
    renderAll();
  }
  el('radiusRange').addEventListener('input', e => setRadius(Number(e.target.value)));
  el('shapeSquare').addEventListener('click', () => setRadius(0));
  el('shapeRounded').addEventListener('click', () => setRadius(22));
  el('shapeCircle').addEventListener('click', () => setRadius(50));

  // Image controls
  el('fitContain').addEventListener('click', () => {
    design.fit = 'contain';
    syncControlsFromDesign();
    renderAll();
  });
  el('fitCover').addEventListener('click', () => {
    design.fit = 'cover';
    syncControlsFromDesign();
    renderAll();
  });
  el('imgScale').addEventListener('input', e => {
    design.imgScale = Number(e.target.value);
    el('imgScaleVal').textContent = design.imgScale + '%';
    renderAll();
  });
  el('imgBgColor').addEventListener('input', e => {
    design.imgBg = P.validHex(e.target.value, design.imgBg);
    el('imgBgHex').textContent = design.imgBg;
    renderAll();
  });
  el('imgTransparent').addEventListener('change', e => {
    design.imgTransparent = e.target.checked;
    renderAll();
  });

  // Manifest options
  el('appNameInput').addEventListener('input', e => {
    const clean = e.target.value.replace(/[\x00-\x1f\x7f]/g, '').trim();
    design.appName = clean || P.DEFAULT_DESIGN.appName;
    saveDesign();
    updateSnippetPreview();
  });
  el('appleOpaque').addEventListener('change', e => {
    design.appleOpaque = e.target.checked;
    saveDesign();
    renderAll();
  });

  // File loading (strictly local memory, zero upload)
  function releaseObjectUrl(url) {
    if (url && typeof URL.revokeObjectURL === 'function') {
      try { URL.revokeObjectURL(url); } catch {}
    }
  }

  function handleFile(file) {
    if (!file) return;
    const isImageMime = ACCEPTED_TYPES.has(file.type) || /\.(png|jpe?g|webp|svg|gif)$/i.test(file.name || '');
    if (!isImageMime) {
      showToast(tr('invalidFile'), 2800);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast(tr('fileTooLarge'), 2800);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        if (uploadedMeta?.objectUrl && uploadedMeta.objectUrl.startsWith('blob:')) {
          releaseObjectUrl(uploadedMeta.objectUrl);
        }
        uploadedImage = img;
        uploadedMeta = {
          name: file.name || 'image',
          width: img.naturalWidth || img.width || 512,
          height: img.naturalHeight || img.height || 512,
          objectUrl: dataUrl
        };
        design.mode = 'image';
        syncControlsFromDesign();
        renderAll();
        showToast(tr('uploadReady'), 1800);
      };
      img.onerror = () => { showToast(tr('invalidFile'), 2800); };
      img.src = dataUrl;
    };
    reader.onerror = () => { showToast(tr('invalidFile'), 2800); };
    reader.readAsDataURL(file);
  }

  const fileInput = el('fileInput');
  el('chooseFile').addEventListener('click', () => fileInput.click());
  el('replaceFile').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', e => {
    handleFile(e.target.files?.[0]);
    fileInput.value = '';
  });

  // Drag and drop on drop zone
  const dropZone = el('dropZone');
  for (const evt of ['dragenter', 'dragover']) {
    dropZone.addEventListener(evt, e => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    });
  }
  for (const evt of ['dragleave', 'drop']) {
    dropZone.addEventListener(evt, e => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
    });
  }
  dropZone.addEventListener('drop', e => {
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  });

  // Remove uploaded image with Undo (R099)
  el('removeImage').addEventListener('click', () => {
    if (!uploadedImage) return;
    const prevImg = uploadedImage;
    const prevMeta = uploadedMeta;
    uploadedImage = null;
    uploadedMeta = null;
    syncControlsFromDesign();
    renderAll();
    showToast(tr('imageRemoved'), 4200, () => {
      uploadedImage = prevImg;
      uploadedMeta = prevMeta;
      syncControlsFromDesign();
      renderAll();
    });
  });

  // Reset design with Undo (R099)
  el('resetDesign').addEventListener('click', () => {
    const prevDesign = Object.assign({}, design);
    const prevImg = uploadedImage;
    const prevMeta = uploadedMeta;
    design = P.sanitizeDesign(P.DEFAULT_DESIGN);
    uploadedImage = null;
    uploadedMeta = null;
    saveDesign();
    syncControlsFromDesign();
    renderAll();
    showToast(tr('designReset'), 4200, () => {
      design = prevDesign;
      uploadedImage = prevImg;
      uploadedMeta = prevMeta;
      saveDesign();
      syncControlsFromDesign();
      renderAll();
    });
  });

  // Convert canvas to PNG Uint8Array
  function canvasToPngBytes(canvas) {
    return new Promise((resolve, reject) => {
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob(async blob => {
          if (!blob) return reject(Error('PNG encode failed'));
          try {
            const buf = await blob.arrayBuffer();
            resolve(new Uint8Array(buf));
          } catch (err) {
            reject(err);
          }
        }, 'image/png');
      } else {
        try {
          const dataUrl = canvas.toDataURL('image/png');
          const b64 = dataUrl.split(',')[1];
          const bin = atob(b64);
          const out = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
          resolve(out);
        } catch (err) {
          reject(err);
        }
      }
    });
  }

  async function buildIconPackageBytes() {
    const img = design.mode === 'image' ? uploadedImage : null;
    P.renderMaster(masterStd, design, img, 'standard');
    P.renderMaster(masterApple, design, img, 'apple');
    P.renderMaster(masterMask, design, img, 'maskable');

    const [png16, png32, png48, pngApple, png192, png512, pngMask] = await Promise.all([
      canvasToPngBytes(P.downscaleCanvas(masterStd, 16, createCanvas)),
      canvasToPngBytes(P.downscaleCanvas(masterStd, 32, createCanvas)),
      canvasToPngBytes(P.downscaleCanvas(masterStd, 48, createCanvas)),
      canvasToPngBytes(P.downscaleCanvas(masterApple, 180, createCanvas)),
      canvasToPngBytes(P.downscaleCanvas(masterStd, 192, createCanvas)),
      canvasToPngBytes(masterStd),
      canvasToPngBytes(masterMask)
    ]);

    const icoBytes = P.buildIco([
      { size: 16, bytes: png16 },
      { size: 32, bytes: png32 },
      { size: 48, bytes: png48 }
    ]);

    const entries = [
      { name: 'favicon.ico', bytes: icoBytes },
      { name: 'favicon-16x16.png', bytes: png16 },
      { name: 'favicon-32x32.png', bytes: png32 },
      { name: 'favicon-48x48.png', bytes: png48 },
      { name: 'apple-touch-icon.png', bytes: pngApple },
      { name: 'icon-192.png', bytes: png192 },
      { name: 'icon-512.png', bytes: png512 },
      { name: 'icon-512-maskable.png', bytes: pngMask },
      { name: 'site.webmanifest', text: P.buildManifest(design) },
      { name: 'snippet.html', text: P.buildSnippet(design) + '\n' },
      { name: 'README.txt', text: P.buildReadme(design) }
    ];

    return P.buildZip(entries);
  }

  // Expose pure package builder for automated verification
  window.__faviconForgeBuildZip = buildIconPackageBytes;

  el('downloadZip').addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    const btn = el('downloadZip');
    const lbl = el('downloadZipLabel');
    btn.disabled = true;
    lbl.textContent = tr('packing');
    try {
      const zipBytes = await buildIconPackageBytes();
      const blob = new Blob([zipBytes], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'favicon-pack.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => releaseObjectUrl(url), 4000);
      el('sizeEstimate').textContent = 'favicon-pack.zip · ' + P.formatBytes(zipBytes.length);
      showToast(tr('zipReady') + ' (' + P.formatBytes(zipBytes.length) + ')', 2400);
    } catch {
      showToast(tr('zipError'), 3200);
    } finally {
      busy = false;
      btn.disabled = false;
      lbl.textContent = tr('downloadZip');
    }
  });

  async function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {}
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  el('copySnippet').addEventListener('click', async () => {
    const ok = await copyText(P.buildSnippet(design));
    if (ok) showToast(tr('snippetCopied'), 1800);
    else {
      el('snippetBox').open = true;
      showToast(tr('copyFailed'), 2600);
    }
  });

  // R053 + R102 share preset (readable summary + safe URL fragment, never leaks uploaded images)
  el('sharePreset').addEventListener('click', async () => {
    const baseUrl = location.protocol === 'file:'
      ? 'https://peterkuo.github.io/favicon-forge/'
      : (location.origin + location.pathname);
    const isImage = design.mode === 'image';
    const shareUrl = isImage ? baseUrl : (baseUrl + P.encodePresetHash(design));
    const summary = isImage
      ? `${tr('appTitle')} — ${tr('shareImageNote')}`
      : `${tr('shareSummary')}: "${design.text}" · ${design.bg} / ${design.fg} · ${design.radius}% radius (${design.appName})`;
    const sharePayload = summary + '\n' + shareUrl;

    if (navigator.share && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: tr('appTitle'), text: summary, url: shareUrl });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    const ok = await copyText(sharePayload);
    if (ok) showToast(isImage ? tr('shareImageNote') : tr('shareCopied'), 2400);
    else showToast(tr('copyFailed'), 2600);
  });

  // Dialog & keyboard shortcuts
  el('help').addEventListener('click', () => dialog.showModal());
  document.addEventListener('keydown', e => {
    const tag = e.target?.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if (!typing && e.key === '?' && !e.ctrlKey && !e.metaKey && !dialog.open) {
      e.preventDefault();
      dialog.showModal();
    }
  });

  // Initial render
  syncControlsFromDesign();
  translate();
  renderAll();
  if (loadedFromHash) showToast(tr('presetApplied'), 2000);
})();

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { window.prompt('URL', u); }
  });
})();
