// zzz — popup.js · github.com/void1x

let tabId = null;
let pdfs  = [];

const body       = document.getElementById('body');
const footer     = document.getElementById('footer');
const pdfCount   = document.getElementById('pdfCount');
const statusText = document.getElementById('statusText');
const clearBtn   = document.getElementById('clearBtn');
const dlAllBtn   = document.getElementById('dlAllBtn');
const refreshBtn = document.getElementById('refreshBtn');

/* ── helpers ── */
function setStatus(txt) {
  statusText.textContent = txt;
}

function safeName(name) {
  return (name || 'document.pdf')
    .replace(/[<>:"/\\|?*]/g, '_')
    .slice(0, 120);
}

function minsLeft(ts) {
  return Math.max(0, 55 - Math.round((Date.now() - ts) / 60000));
}

/* ── render ── */
function render(list) {
  pdfs = list;

  if (!list.length) {
    body.innerHTML = `
      <div class="idle">
        <div class="idle-label">no captures yet</div>
        <div class="idle-hint">
          open any <b>pdf material</b> on the<br>
          e-learning site — it's captured<br>
          automatically, no action needed.
        </div>
        <button class="btn btn-ghost" id="idleRefreshBtn" style="margin-top:4px;align-self:flex-start;">↺ refresh</button>
      </div>`;
    document.getElementById('idleRefreshBtn').addEventListener('click', () => refresh());
    footer.style.display = 'none';
    setStatus('listening');
    return;
  }

  pdfCount.textContent  = list.length;
  footer.style.display  = 'flex';
  setStatus(`${list.length} captured`);

  body.innerHTML = list.map((p, i) => {
    const mins    = minsLeft(p.timestamp);
    const expired = mins <= 0;
    const ttlHtml = expired
      ? `<span class="expired">link expired — reopen pdf</span>`
      : `<span class="ttl">${mins}m</span> remaining`;

    return `
      <div class="row">
        <div class="row-info">
          <div class="row-name" title="${p.filename}">${p.filename}</div>
          <div class="row-meta">${ttlHtml}</div>
        </div>
        <button class="dl" data-i="${i}" ${expired ? 'disabled' : ''} title="download">↓</button>
      </div>`;
  }).join('');

  body.querySelectorAll('.dl').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = pdfs[+btn.dataset.i];
      if (p) doDownload(p, btn);
    });
  });
}

/* ── download ── */
function doDownload(p, btn) {
  btn.textContent = '…';
  btn.disabled = true;
  chrome.runtime.sendMessage(
    { action: 'download', url: p.url, filename: safeName(p.filename) },
    res => {
      if (res?.success) {
        btn.textContent = '✓';
        btn.classList.add('ok');
      } else {
        btn.textContent = '✗';
        btn.classList.add('fail');
        btn.disabled = false;
        setStatus('failed — link may have expired');
      }
    }
  );
}

/* ── refresh loop ── */
function refresh() {
  if (!tabId) return;
  chrome.runtime.sendMessage({ action: 'getPDFs', tabId }, res => {
    if (chrome.runtime.lastError) return;
    render(res?.pdfs || []);
  });
}

/* ── init ── */
(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab.id;
  refresh();
})();

chrome.runtime.onMessage.addListener(msg => {
  if (msg.action === 'pdfCaptured' && msg.tabId === tabId) refresh();
});

clearBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ action: 'clearPDFs', tabId }, () => render([]));
});

dlAllBtn.addEventListener('click', () => {
  body.querySelectorAll('.dl:not([disabled]):not(.ok)').forEach(btn => {
    const p = pdfs[+btn.dataset.i];
    if (p) doDownload(p, btn);
  });
});

refreshBtn.addEventListener('click', () => refresh());
