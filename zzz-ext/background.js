/**
 * zzz — background.js
 * Service worker. Runs persistently and intercepts network requests.
 *
 * Capture pipeline:
 *   1. onBeforeSendHeaders  → harvest AuthorizationToken JWT per tab
 *   2. onBeforeRequest      → detect /api/assets/signed-url calls
 *   3. onBeforeRequest      → intercept storage.googleapis.com signed URLs  ← main capture
 *   4. onResponseStarted    → fallback: catch any application/pdf response
 *
 * @author void1x (https://github.com/void1x)
 * @license MIT
 */

const state = {
  /** @type {Object.<number, Array>} tabId → captured pdf objects */
  capturedPDFs: {},
  /** @type {Object.<number, string>} tabId → latest JWT seen */
  authTokens: {},
};

// ─────────────────────────────────────────────────────────────
// 1. harvest auth tokens
// ─────────────────────────────────────────────────────────────
chrome.webRequest.onBeforeSendHeaders.addListener(
  (details) => {
    if (!details.url.includes('api.paruluniversity.ac.in')) return;
    const authHeader = details.requestHeaders?.find(
      (h) => h.name.toLowerCase() === 'authorizationtoken'
    );
    if (authHeader) state.authTokens[details.tabId] = authHeader.value;
  },
  { urls: ['https://api.paruluniversity.ac.in/*'] },
  ['requestHeaders']
);

// ─────────────────────────────────────────────────────────────
// 2. detect signed-url api calls (log raw GCS path for debugging)
// ─────────────────────────────────────────────────────────────
chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (!details.url.includes('/api/assets/signed-url')) return;
    try {
      const rawGcsUrl = new URL(details.url).searchParams.get('url');
      if (rawGcsUrl) {
        state._pendingGcs = state._pendingGcs || {};
        state._pendingGcs[details.tabId] = rawGcsUrl;
      }
    } catch (_) {}
  },
  { urls: ['https://api.paruluniversity.ac.in/*'] }
);

// ─────────────────────────────────────────────────────────────
// 3. intercept GCS signed URL requests — main capture point
//    the signed url is directly downloadable with the same auth
//    and ttl the browser used. we just store it.
// ─────────────────────────────────────────────────────────────
chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    const { url, tabId } = details;
    if (!url.includes('storage.googleapis.com')) return;
    if (!url.includes('X-Goog-Signature')) return;
    if (tabId < 0) return;

    const filename = extractFilename(url);
    const baseUrl  = url.split('?')[0];

    if (!state.capturedPDFs[tabId]) state.capturedPDFs[tabId] = [];
    const duplicate = state.capturedPDFs[tabId].some((p) => p.baseUrl === baseUrl);
    if (!duplicate) {
      state.capturedPDFs[tabId].push({ url, baseUrl, filename, timestamp: Date.now() });
      chrome.runtime.sendMessage({ action: 'pdfCaptured', tabId }).catch(() => {});
    }
  },
  { urls: ['https://storage.googleapis.com/*'] }
);

// ─────────────────────────────────────────────────────────────
// 4. fallback — content-type detection for non-GCS pdfs
// ─────────────────────────────────────────────────────────────
chrome.webRequest.onResponseStarted.addListener(
  (details) => {
    const { url, tabId } = details;
    if (tabId < 0) return;
    const ct = (details.responseHeaders || [])
      .find((h) => h.name.toLowerCase() === 'content-type')?.value || '';
    if (!ct.includes('application/pdf')) return;
    // skip — already captured via step 3
    if (url.includes('storage.googleapis.com') && url.includes('X-Goog-Signature')) return;

    const baseUrl  = url.split('?')[0];
    const filename = extractFilename(url);
    if (!state.capturedPDFs[tabId]) state.capturedPDFs[tabId] = [];
    const duplicate = state.capturedPDFs[tabId].some((p) => p.baseUrl === baseUrl);
    if (!duplicate) {
      state.capturedPDFs[tabId].push({ url, baseUrl, filename, timestamp: Date.now() });
      chrome.runtime.sendMessage({ action: 'pdfCaptured', tabId }).catch(() => {});
    }
  },
  { urls: ['<all_urls>'] },
  ['responseHeaders']
);

// ─────────────────────────────────────────────────────────────
// helpers
// ─────────────────────────────────────────────────────────────

/**
 * Derive a readable filename from a GCS url.
 * GCS paths: /bucket/<uuid>-actual-name.pdf — strip the uuid prefix.
 * @param {string} url
 * @returns {string}
 */
function extractFilename(url) {
  try {
    const parts   = new URL(url).pathname.split('/');
    const raw     = decodeURIComponent(parts[parts.length - 1]);
    const cleaned = raw.replace(/^[a-f0-9-]{36}-/, '');
    const name    = cleaned || raw;
    return name.toLowerCase().endsWith('.pdf') ? name : name + '.pdf';
  } catch (_) {
    return 'document.pdf';
  }
}

// cleanup when tab closes
chrome.tabs.onRemoved.addListener((tabId) => {
  delete state.capturedPDFs[tabId];
  delete state.authTokens[tabId];
});

// ─────────────────────────────────────────────────────────────
// message handler (popup <-> background)
//
// accepted messages:
//   getPDFs   { tabId }         → { pdfs: [...] }
//   clearPDFs { tabId }         → { ok: true }
//   download  { url, filename } → { success, downloadId? }
// ─────────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, _sender, respond) => {
  switch (msg.action) {
    case 'getPDFs': {
      const pdfs  = state.capturedPDFs[msg.tabId] || [];
      const TTL   = 55 * 60 * 1000; // 55min (GCS signs for 1hr, 5min safety margin)
      const fresh = pdfs.filter((p) => Date.now() - p.timestamp < TTL);
      state.capturedPDFs[msg.tabId] = fresh;
      respond({ pdfs: fresh });
      return true;
    }
    case 'clearPDFs': {
      delete state.capturedPDFs[msg.tabId];
      respond({ ok: true });
      return true;
    }
    case 'download': {
      chrome.downloads.download(
        { url: msg.url, filename: msg.filename || 'document.pdf', saveAs: false },
        (downloadId) => {
          if (chrome.runtime.lastError) {
            respond({ success: false, error: chrome.runtime.lastError.message });
          } else {
            respond({ success: true, downloadId });
          }
        }
      );
      return true;
    }
  }
});
