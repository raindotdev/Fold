# changelog

all notable changes to zzz are documented here.  
format follows [keep a changelog](https://keepachangelog.com/en/1.0.0/).

---

## [3.0.0] — 2026-04-12

### added
- passive gcs signed url interception via `chrome.webRequest`
- per-tab pdf capture with 55-minute expiry tracking
- batch download ("↓ all") in popup
- expiry countdown shown per captured file
- fallback: captures any `application/pdf` content-type response

### changed
- complete ui rewrite — minimal dark aesthetic, dm mono typeface
- renamed extension to **zzz**
- removed dom scanning (scan button) — fully passive now
- removed watch mode — interception is always active

### removed
- `content.js` — dom scanning no longer needed
- manual scan / watch ui controls

---

## [2.0.0] — 2026-03-28

### added
- watch mode: polls background for intercepted urls while popup is open
- webRequest-based network interception for xhr/fetch pdf requests
- dual-mode ui: dom scan + network watch

### changed
- background service worker now handles webRequest listeners
- popup redesigned with two-mode layout

---

## [1.0.0] — 2026-03-28

### added
- initial release
- dom scan: detects pdf urls from anchors, embeds, iframes, page source
- popup ui with per-file download buttons
- download via `chrome.downloads` api
