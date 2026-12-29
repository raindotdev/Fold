# Fold changelog

## [4.5.0](https://github.com/raindotdev/Fold/releases/tag/v4.5.0)

- Added PowerPoint downloads and support for PDFs and Office files with incorrect portal labels. Open items labeled **Link** once to identify them.
- Fixed downloads for titles with repeated spaces and distinguished duplicate titles by their position in the topic.
- Report missing file URLs without stopping the rest of the batch. Access restrictions still stop the queue.
- Show the guide on first launch, include installation instructions in the ZIP and add an optional GitHub star link.
- Use SF Pro Medium where available and bundled DM Sans elsewhere.

## [4.4.1](https://github.com/raindotdev/Fold/releases/tag/v4.4.1)

- Fixed downloads from the topic list and PDF viewer when the portal omits `.pdf` from a display title, such as `Unit 1`.

## [4.4.0](https://github.com/raindotdev/Fold/releases/tag/v4.4.0)

- Added a built-in How to use guide for PDFs, Word links, batch selection and finding saved files. Close it with Done or Escape to return to your selection.
## Unreleased

- Removed the obsolete Rust and WebAssembly project from the active tree. [Historical source](https://github.com/raindotdev/Fold/tree/v4.3.0/legacy) remains available.
- Clarified visible attribution for forks distributed under the Fold Attribution License.
## [4.3.0](https://github.com/raindotdev/Fold/releases/tag/v4.3.0)

- Packaged Fold for desktop Chromium browsers and tested unpacked installation in Chrome and Chromium.
- Added the Made by Shashi credit and opt-in links to Instagram, LinkedIn and X.
- Added the full brand kit, store artwork and privacy notice.
- Introduced visible attribution terms for new Fold contributions. Prior licenses remain in effect.

## [4.2.0](https://github.com/raindotdev/Fold/releases/tag/v4.2.0)

- Renamed Andromeda to Fold and added a folded F mark, local typography, neutral themes and reduced-motion support.
- Added original Word downloads from supported university Office embeds and mixed file selection. Open Word links once per page to identify them.
- Kept the same permissions and CDN restriction.

## [4.1.0](https://github.com/raindotdev/Fold/releases/tag/v4.1.0)

- Introduced a connected A icon and original network illustration.
- Added automatic dark mode, grouped file rows and a dedicated current PDF card.
- Added selection counts to the download button and a Deselect all action.
- Kept the same download engine and permissions.

## [4.0.0](https://github.com/raindotdev/Fold/releases/tag/v4.0.0)

- Succeeded ZzZ with the Chrome classroom downloader developed as UniPDF.
- Added topic selection, direct viewer actions, serial downloads, progress and stop controls.
- Introduced the Andromeda identity, constellation artwork and high-contrast popup.
- Replaced the build requirement with a ready-to-load Chrome ZIP. Archived the previous Rust and WebAssembly implementation under `legacy/`.

## [3.2.0]

- Ported PDF processing, capture lists, and popup behavior to Rust and WebAssembly.
- Reused per-tab capture lists in memory and grouped storage writes during capture bursts.
- Included the Rust source archive for Firefox review.

## [3.1.0]

- Consolidated the extension into one source tree with Chromium, Firefox, and Safari packages.
- Limited PDF capture to the Parul University workflow and removed the unused authorization-header listener.
- Moved capture lists to browser session storage so they survive a background restart.
- Refreshes renewed links and uses a signed link's expiry when available.
- Uses Safari's viewer to open and save captured PDFs.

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
