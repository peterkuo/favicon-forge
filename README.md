# Favicon Packager (`favicon-forge`)

> **Status:** `v001 · Beta` — local build complete, pending GitHub Pages publication.

Create real multi-size website and PWA icon kits 100% locally in your browser with zero uploads and zero external runtime dependencies.

## Features

- **Monogram Designer:** Enter 1–3 characters, choose from 4 font families (`Sans`, `Serif`, `Mono`, `Rounded`), 8 curated low-saturation palettes, solid or subtle gradient backgrounds, custom hex colors, and adjustable corner radius / glyph scale.
- **Image Upload:** Drag and drop or choose a PNG, JPG, WebP, SVG or GIF file directly in browser memory. Toggle `Fit` / `Fill`, scale, corner radius, transparency, and solid backdrop fill for iOS Home Screen icons (prevents black corners).
- **Live Context Previews:** Light browser tab, dark browser tab, iOS Home Screen tile, Android maskable adaptive circle, and actual pixel-size strip (`16`, `32`, `48`, `64` px).
- **One-Click ZIP Packager:** Downloads `favicon-pack.zip` containing real binary files:
  - `favicon.ico` (multi-resolution 16×16, 32×32, 48×48 PNG-in-ICO)
  - `favicon-16x16.png`, `favicon-32x32.png`, `favicon-48x48.png`
  - `apple-touch-icon.png` (180×180)
  - `icon-192.png`, `icon-512.png`, `icon-512-maskable.png`
  - `site.webmanifest`
  - `snippet.html` (ready-to-paste `<link>` tags)
  - `README.txt`
- **Copy & Share:** Copy HTML `<link>` tags or share geometric monogram presets via URL fragment (`#...`). Uploaded images stay strictly on your device and are never included in share links or `localStorage`.
- **Offline Ready:** Single-file `offline.html` works fully disconnected (`Ctrl+S` / `⌘S`).

## Languages

Beta `v001` provides full **English** and **Traditional Chinese (`zh-TW`)** UI. Other 16 supported locales currently fall back cleanly to English for tool-specific controls while keeping all inherited system strings and RTL layout (`ar`) functional. All 18 localized directory names are configured in `tools/directory-names.json`.

## Privacy & Analytics

- All image decoding, progressive supersampled resizing, ICO assembly, and CRC32-verified ZIP creation run strictly inside browser memory.
- Only online visits to the published GitHub Pages root count anonymous page views via GoatCounter (`https://taione.goatcounter.com/count`, fixed path `/favicon-forge/`, no URL parameters or input data). Offline HTML and local previews never send analytics.

## Local Development

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## License & Author

Released under the [MIT License](LICENSE) © 2026 TaiOne.

I write under the pen name **TaiOne**, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.
