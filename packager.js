'use strict';

// Pure local binary packager for Favicon & App Icon Packager (zero dependencies).
// Generates real multi-size ICO (PNG-in-ICO), CRC32-verified ZIP (STORE), HTML snippet,
// web manifest JSON, and safe share-preset URL fragments.
(function (root) {
  const DEFAULT_DESIGN = Object.freeze({
    mode: 'text',
    text: 'F',
    font: 'sans',
    bg: '#2e5244',
    bg2: '#1f3a30',
    fg: '#f5f3ec',
    bgStyle: 'solid',
    radius: 22,
    textScale: 62,
    fit: 'contain',
    imgScale: 84,
    imgBg: '#ffffff',
    imgTransparent: false,
    appleOpaque: true,
    appName: 'My App'
  });

  const PRESETS = Object.freeze([
    { id: 'forest', bg: '#2e5244', bg2: '#1d362c', fg: '#f5f3ec', label: 'Forest' },
    { id: 'ink', bg: '#232825', bg2: '#111513', fg: '#f6f4ee', label: 'Ink' },
    { id: 'paper', bg: '#f5f2ea', bg2: '#e2ddd1', fg: '#232825', label: 'Paper' },
    { id: 'terracotta', bg: '#9e4731', bg2: '#753121', fg: '#faf5ef', label: 'Terracotta' },
    { id: 'slate', bg: '#314659', bg2: '#1f2e3c', fg: '#f2f5f8', label: 'Slate' },
    { id: 'ochre', bg: '#a37624', bg2: '#7a5514', fg: '#fbf8f0', label: 'Ochre' },
    { id: 'sage', bg: '#5a7364', bg2: '#3f5347', fg: '#f6f5f0', label: 'Sage' },
    { id: 'plum', bg: '#58384a', bg2: '#3b2431', fg: '#f7f2f5', label: 'Plum' }
  ]);

  const FONTS = Object.freeze({
    sans: '700 {S}px system-ui, -apple-system, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif',
    serif: '700 {S}px Georgia, "Times New Roman", "Noto Serif TC", "PMingLiU", serif',
    mono: '700 {S}px ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
    rounded: '700 {S}px ui-rounded, "Hiragino Maru Gothic ProN", system-ui, sans-serif'
  });

  // IEEE 802.3 CRC-32 lookup table
  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function u16le(view, offset, value) {
    view.setUint16(offset, value & 0xffff, true);
  }

  function u32le(view, offset, value) {
    view.setUint32(offset, value >>> 0, true);
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(String(str));
    return Uint8Array.from(Buffer.from(String(str), 'utf8'));
  }

  function concatBytes(chunks) {
    let total = 0;
    for (const c of chunks) total += c.length;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    return out;
  }

  function isPng(bytes) {
    return bytes && bytes.length >= 24 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  }

  // Build real multi-resolution ICO container holding PNG payloads (standard since Vista,
  // supported natively by Chrome, Edge, Firefox, Safari, Windows, and macOS).
  function buildIco(images) {
    if (!Array.isArray(images) || images.length === 0) {
      throw Error('buildIco requires at least one image entry');
    }
    for (const img of images) {
      if (!Number.isInteger(img.size) || img.size < 1 || img.size > 256) {
        throw Error('ICO frame size must be an integer between 1 and 256');
      }
      if (!(img.bytes instanceof Uint8Array) || !isPng(img.bytes)) {
        throw Error('ICO frame must be valid PNG bytes');
      }
    }
    const count = images.length;
    const headerLen = 6 + count * 16;
    const header = new Uint8Array(headerLen);
    const view = new DataView(header.buffer);
    u16le(view, 0, 0); // reserved
    u16le(view, 2, 1); // type: 1 = icon
    u16le(view, 4, count);

    let offset = headerLen;
    const blobs = [header];
    for (let i = 0; i < count; i++) {
      const { size, bytes } = images[i];
      const base = 6 + i * 16;
      const dim = size === 256 ? 0 : size;
      header[base + 0] = dim; // width
      header[base + 1] = dim; // height
      header[base + 2] = 0;   // color count
      header[base + 3] = 0;   // reserved
      u16le(view, base + 4, 1);  // color planes
      u16le(view, base + 6, 32); // bits per pixel
      u32le(view, base + 8, bytes.length);
      u32le(view, base + 12, offset);
      blobs.push(bytes);
      offset += bytes.length;
    }
    return concatBytes(blobs);
  }

  function dosDateTime(date = new Date()) {
    const year = Math.max(1980, date.getFullYear());
    const dosTime = ((date.getHours() & 0x1f) << 11) |
      ((date.getMinutes() & 0x3f) << 5) |
      ((Math.floor(date.getSeconds() / 2)) & 0x1f);
    const dosDate = (((year - 1980) & 0x7f) << 9) |
      (((date.getMonth() + 1) & 0x0f) << 5) |
      (date.getDate() & 0x1f);
    return { dosTime, dosDate };
  }

  // Zero-dependency binary ZIP builder using STORE (method 0, ideal for PNG/ICO payloads).
  function buildZip(entries, date = new Date()) {
    if (!Array.isArray(entries) || entries.length === 0) {
      throw Error('buildZip requires at least one file entry');
    }
    const { dosTime, dosDate } = dosDateTime(date);
    const parts = [];
    const central = [];
    let offset = 0;

    for (const entry of entries) {
      const nameStr = String(entry.name || '').replace(/^[\\/]+/, '').replaceAll('\\', '/');
      if (!nameStr || nameStr.includes('..')) throw Error('Invalid ZIP entry name: ' + entry.name);
      const nameBytes = utf8Bytes(nameStr);
      const data = entry.bytes instanceof Uint8Array ? entry.bytes : utf8Bytes(entry.text ?? '');
      const crc = crc32(data);

      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      u32le(lv, 0, 0x04034b50); // local file header signature
      u16le(lv, 4, 20);         // version needed to extract
      u16le(lv, 6, 0x0800);     // general purpose flag: UTF-8
      u16le(lv, 8, 0);          // compression: STORE
      u16le(lv, 10, dosTime);
      u16le(lv, 12, dosDate);
      u32le(lv, 14, crc);
      u32le(lv, 18, data.length);
      u32le(lv, 22, data.length);
      u16le(lv, 26, nameBytes.length);
      u16le(lv, 28, 0);         // extra length
      local.set(nameBytes, 30);

      const cd = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cd.buffer);
      u32le(cv, 0, 0x02014b50); // central dir header signature
      u16le(cv, 4, 20);         // version made by
      u16le(cv, 6, 20);         // version needed
      u16le(cv, 8, 0x0800);     // UTF-8
      u16le(cv, 10, 0);         // STORE
      u16le(cv, 12, dosTime);
      u16le(cv, 14, dosDate);
      u32le(cv, 16, crc);
      u32le(cv, 20, data.length);
      u32le(cv, 24, data.length);
      u16le(cv, 28, nameBytes.length);
      u16le(cv, 30, 0);         // extra length
      u16le(cv, 32, 0);         // comment length
      u16le(cv, 34, 0);         // disk number
      u16le(cv, 36, 0);         // internal attrs
      u32le(cv, 38, 0);         // external attrs
      u32le(cv, 42, offset);    // relative offset of local header
      cd.set(nameBytes, 46);

      parts.push(local, data);
      central.push(cd);
      offset += local.length + data.length;
    }

    const centralBytes = concatBytes(central);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    u32le(ev, 0, 0x06054b50); // EOCD signature
    u16le(ev, 4, 0);
    u16le(ev, 6, 0);
    u16le(ev, 8, entries.length);
    u16le(ev, 10, entries.length);
    u32le(ev, 12, centralBytes.length);
    u32le(ev, 16, offset);
    u16le(ev, 20, 0);

    return concatBytes([...parts, centralBytes, eocd]);
  }

  function validHex(value, fallback) {
    const raw = String(value ?? '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
    if (/^[0-9a-fA-F]{6}$/.test(raw)) return '#' + raw.toLowerCase();
    return fallback;
  }

  function clampInt(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  function escapeAttr(str) {
    return String(str ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('"', '&quot;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  }

  function darkenHex(hex, amount = 0.24) {
    const clean = validHex(hex, '#2e5244').slice(1);
    const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - amount)));
    const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - amount)));
    const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - amount)));
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  }

  function sanitizeDesign(input) {
    const src = input && typeof input === 'object' ? input : {};
    const mode = src.mode === 'image' ? 'image' : 'text';
    const font = Object.hasOwn(FONTS, src.font) ? src.font : DEFAULT_DESIGN.font;
    const bgStyle = src.bgStyle === 'gradient' ? 'gradient' : 'solid';
    const fit = src.fit === 'cover' ? 'cover' : 'contain';
    const bg = validHex(src.bg, DEFAULT_DESIGN.bg);
    const bg2 = validHex(src.bg2, darkenHex(bg, 0.24));
    const fg = validHex(src.fg, DEFAULT_DESIGN.fg);
    const imgBg = validHex(src.imgBg, DEFAULT_DESIGN.imgBg);
    const textRaw = typeof src.text === 'string' ? src.text.replace(/[\x00-\x1f\x7f]/g, '').trim() : DEFAULT_DESIGN.text;
    // Limit to 3 grapheme-friendly code points to keep 16px legibility sharp
    const text = [...textRaw].slice(0, 3).join('') || '';
    const appNameRaw = typeof src.appName === 'string' ? src.appName.replace(/[\x00-\x1f\x7f]/g, '').trim() : DEFAULT_DESIGN.appName;
    const appName = [...appNameRaw].slice(0, 48).join('') || DEFAULT_DESIGN.appName;
    return {
      mode,
      text: text || DEFAULT_DESIGN.text,
      font,
      bg,
      bg2,
      fg,
      bgStyle,
      radius: clampInt(src.radius, 0, 50, DEFAULT_DESIGN.radius),
      textScale: clampInt(src.textScale, 32, 86, DEFAULT_DESIGN.textScale),
      fit,
      imgScale: clampInt(src.imgScale, 50, 140, DEFAULT_DESIGN.imgScale),
      imgBg,
      imgTransparent: Boolean(src.imgTransparent),
      appleOpaque: src.appleOpaque !== false,
      appName
    };
  }

  function themeColorFor(design) {
    const d = sanitizeDesign(design);
    if (d.mode === 'image') return d.imgTransparent ? '#ffffff' : d.imgBg;
    return d.bg;
  }

  function buildManifest(design) {
    const d = sanitizeDesign(design);
    const theme = themeColorFor(d);
    const shortName = [...d.appName].slice(0, 16).join('');
    return JSON.stringify({
      name: d.appName,
      short_name: shortName,
      start_url: './',
      display: 'standalone',
      background_color: theme,
      theme_color: theme,
      icons: [
        { src: './icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: './icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: './icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
      ]
    }, null, 2) + '\n';
  }

  function buildSnippet(design) {
    const d = sanitizeDesign(design);
    const theme = themeColorFor(d);
    return [
      '<!-- Favicons & App Icons (generated locally with Favicon Packager) -->',
      '<link rel="icon" href="./favicon.ico" sizes="16x16 32x32 48x48">',
      '<link rel="icon" type="image/png" sizes="32x32" href="./favicon-32x32.png">',
      '<link rel="icon" type="image/png" sizes="16x16" href="./favicon-16x16.png">',
      '<link rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png">',
      '<link rel="manifest" href="./site.webmanifest">',
      `<meta name="theme-color" content="${escapeAttr(theme)}">`
    ].join('\n');
  }

  function buildReadme(design) {
    const d = sanitizeDesign(design);
    return [
      `${d.appName} — Icon Kit`,
      '',
      'Files included:',
      '- favicon.ico           Multi-size ICO (16x16, 32x32, 48x48 PNG-in-ICO)',
      '- favicon-16x16.png     Browser tab icon (16x16)',
      '- favicon-32x32.png     Retina tab / bookmark icon (32x32)',
      '- favicon-48x48.png     Search / desktop shortcut icon (48x48)',
      '- apple-touch-icon.png  iOS / iPadOS Home Screen icon (180x180)',
      '- icon-192.png          Android / PWA icon (192x192)',
      '- icon-512.png          PWA splash / store icon (512x512)',
      '- icon-512-maskable.png Android adaptive safe-zone icon (512x512)',
      '- site.webmanifest      Starter Web App Manifest',
      '- snippet.html          Ready-to-paste HTML <link> tags',
      '',
      'Usage:',
      '1. Copy all image files and site.webmanifest to your website root (or adjust paths).',
      '2. Paste the tags from snippet.html inside your <head>.',
      '',
      'Generated 100% locally in your browser — nothing was uploaded.',
      'Tool by TaiOne (MIT License).'
    ].join('\n') + '\n';
  }

  function encodePresetHash(design) {
    const d = sanitizeDesign(design);
    const params = new URLSearchParams();
    params.set('mode', 'text');
    params.set('text', d.text);
    params.set('bg', d.bg.slice(1));
    if (d.bgStyle === 'gradient') {
      params.set('style', 'gradient');
      params.set('bg2', d.bg2.slice(1));
    }
    params.set('fg', d.fg.slice(1));
    params.set('font', d.font);
    params.set('radius', String(d.radius));
    params.set('scale', String(d.textScale));
    if (d.appName && d.appName !== DEFAULT_DESIGN.appName) {
      params.set('name', d.appName);
    }
    return '#' + params.toString();
  }

  function decodePresetHash(hashStr) {
    const clean = String(hashStr ?? '').replace(/^#/, '').trim();
    if (!clean) return null;
    const params = new URLSearchParams(clean);
    const hasAny = ['text', 'bg', 'fg', 'font', 'radius', 'scale', 'style', 'name'].some(k => params.has(k));
    if (!hasAny) return null;
    const patch = { mode: 'text' };
    if (params.has('text')) patch.text = params.get('text');
    if (params.has('bg')) patch.bg = validHex(params.get('bg'), DEFAULT_DESIGN.bg);
    if (params.has('bg2')) patch.bg2 = validHex(params.get('bg2'), darkenHex(patch.bg || DEFAULT_DESIGN.bg, 0.24));
    if (params.has('style')) patch.bgStyle = params.get('style') === 'gradient' ? 'gradient' : 'solid';
    if (params.has('fg')) patch.fg = validHex(params.get('fg'), DEFAULT_DESIGN.fg);
    if (params.has('font') && Object.hasOwn(FONTS, params.get('font'))) patch.font = params.get('font');
    if (params.has('radius')) patch.radius = clampInt(params.get('radius'), 0, 50, DEFAULT_DESIGN.radius);
    if (params.has('scale')) patch.textScale = clampInt(params.get('scale'), 32, 86, DEFAULT_DESIGN.textScale);
    if (params.has('name')) patch.appName = params.get('name');
    return sanitizeDesign(patch);
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    if (rad === 0) {
      ctx.rect(x, y, w, h);
    } else if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, rad);
    } else {
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      ctx.lineTo(x + rad, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
    }
    ctx.closePath();
  }

  function drawBadgeBackground(ctx, size, d, forceOpaque, fullBleed) {
    const radiusPx = fullBleed ? 0 : (size * d.radius) / 100;
    roundRectPath(ctx, 0, 0, size, size, radiusPx);
    if (d.mode === 'image') {
      if (d.imgTransparent && !forceOpaque) {
        return true; // clip only, keep transparent
      }
      ctx.fillStyle = d.imgBg;
      ctx.fill();
      return true;
    }
    if (d.bgStyle === 'gradient') {
      const grad = ctx.createLinearGradient(0, 0, size, size);
      grad.addColorStop(0, d.bg);
      grad.addColorStop(1, d.bg2);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = d.bg;
    }
    ctx.fill();
    return true;
  }

  // Render master 512px artwork onto a canvas element.
  // variant: 'standard' | 'apple' (opaque square, no pre-cut corners) | 'maskable' (opaque + safe zone)
  function renderMaster(canvas, design, uploadedImage, variant = 'standard') {
    const d = sanitizeDesign(design);
    const size = 512;
    if (canvas.width !== size) canvas.width = size;
    if (canvas.height !== size) canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    const isApple = variant === 'apple';
    const isMaskable = variant === 'maskable';
    const forceOpaque = (isApple && d.appleOpaque) || isMaskable;
    const fullBleed = isApple || isMaskable;

    ctx.save();
    drawBadgeBackground(ctx, size, d, forceOpaque, fullBleed);
    ctx.clip();

    if (d.mode === 'image' && uploadedImage) {
      const iw = uploadedImage.naturalWidth || uploadedImage.width || 1;
      const ih = uploadedImage.naturalHeight || uploadedImage.height || 1;
      const safeFactor = isMaskable ? 0.72 : 1.0;
      const scalePct = (d.imgScale / 100) * safeFactor;
      let drawW, drawH;
      if (d.fit === 'cover') {
        const base = Math.max(size / iw, size / ih) * safeFactor;
        drawW = iw * base * (d.imgScale / 100);
        drawH = ih * base * (d.imgScale / 100);
      } else {
        const base = Math.min(size / iw, size / ih);
        drawW = iw * base * scalePct;
        drawH = ih * base * scalePct;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(uploadedImage, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
    } else {
      const label = d.text || 'F';
      const safeFactor = isMaskable ? 0.72 : (isApple ? 0.92 : 1.0);
      const lenAdjust = [...label].length >= 3 ? 0.68 : ([...label].length === 2 ? 0.80 : 1.0);
      const fontSize = Math.round(size * (d.textScale / 100) * safeFactor * lenAdjust);
      ctx.font = FONTS[d.font].replace('{S}', String(fontSize));
      ctx.fillStyle = d.fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const metrics = ctx.measureText(label);
      const hasBox = Number.isFinite(metrics.actualBoundingBoxAscent) &&
        Number.isFinite(metrics.actualBoundingBoxDescent);
      const cx = hasBox && Number.isFinite(metrics.actualBoundingBoxLeft) && Number.isFinite(metrics.actualBoundingBoxRight)
        ? size / 2 + (metrics.actualBoundingBoxLeft - metrics.actualBoundingBoxRight) / 2
        : size / 2;
      const cy = hasBox
        ? size / 2 + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2
        : size / 2 + fontSize * 0.34;
      ctx.fillText(label, cx, cy);
    }
    ctx.restore();
    return canvas;
  }

  // Progressive halving downscale keeps 16x16 and 32x32 favicons crisp without aliasing.
  function downscaleCanvas(sourceCanvas, targetSize, createCanvas) {
    let cur = sourceCanvas;
    let w = cur.width;
    while (w > targetSize * 2) {
      const next = Math.max(targetSize, Math.round(w / 2));
      const step = createCanvas(next);
      const ctx = step.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(cur, 0, 0, next, next);
      cur = step;
      w = next;
    }
    const out = createCanvas(targetSize);
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(cur, 0, 0, targetSize, targetSize);
    return out;
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
  }

  const api = {
    DEFAULT_DESIGN,
    PRESETS,
    FONTS,
    crc32,
    isPng,
    buildIco,
    buildZip,
    validHex,
    darkenHex,
    sanitizeDesign,
    themeColorFor,
    buildManifest,
    buildSnippet,
    buildReadme,
    encodePresetHash,
    decodePresetHash,
    renderMaster,
    downscaleCanvas,
    formatBytes
  };

  root.FaviconForgePackager = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
