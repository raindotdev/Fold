(() => {
  const rows = 'article[role="button"][aria-label^="Open: "]';
  const back = 'button[aria-label^="Back to topic"]';
  const heading = () => [...document.querySelectorAll('h2')].find(h => /\.pdf$/i.test(h.innerText.trim()));
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const stop = message => { throw new Error(message); };
  const blocked = () => /downloads? (?:are |is )?(?:disabled|not allowed|restricted|blocked)|access denied|permission denied|not authorized|session expired/i.test(document.body.innerText);
  function scan() {
    const crumbs = [...document.querySelectorAll('nav[aria-label="Breadcrumb"] button')].map(b => b.innerText.trim());
    const files = [...document.querySelectorAll(rows)].flatMap(element => {
      const match = /^Open: (.+\.pdf) — pdf(?: \(not viewed\))?$/i.exec(element.getAttribute('aria-label'));
      return match && element.getClientRects().length && !element.closest('[inert],[aria-disabled="true"],[disabled]')
        ? [{title: match[1], element}] : [];
    });
    return {subject: crumbs[1], topic: crumbs[2] || document.querySelector('nav[aria-label="Breadcrumb"]')?.innerText.trim().split(/\n/).at(-1).trim(), files, viewer: !!document.querySelector(back)};
  }
  function summary() {
    const {subject,topic,files,viewer} = scan();
    return {subject,topic,viewer,current:viewer ? heading()?.innerText.trim() : undefined,titles:files.map(f => f.title)};
  }
  async function until(check, message, timeout = 30000) {
    const end = Date.now() + timeout;
    do {
      if (blocked()) stop('Access or download restricted. Check the portal.');
      const value = check();
      if (value) return value;
      await delay(250);
    } while (Date.now() < end);
    stop(message);
  }
  async function resolveFile({subject,topic,title}) {
    const page = scan();
    if (page.subject !== subject || page.topic !== topic || page.viewer || blocked())
      stop('Topic changed or access restricted. Check the portal.');
    const matches = page.files.filter(f => f.title === title);
    if (matches.length !== 1) stop('File missing or duplicate title. Open this file manually.');
    const urls = new Set();
    let renderedAt = 0, denied = false;
    const observer = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (entry.initiatorType !== 'fetch' || !entry.name.startsWith(cdnOrigin + '/')) continue;
        if (entry.responseStatus >= 400) denied = true;
        if (allowedPDF(entry.name) && [200,206].includes(entry.responseStatus)) urls.add(entry.name);
      }
    });
    observer.observe({entryTypes:['resource']});
    try {
      matches[0].element.click();
      return await until(() => {
        if (denied) stop('The file server refused the request. Queue stopped.');
        if (urls.size > 1) stop('Several PDFs loaded together. Unable to identify the selected file.');
        if (heading()?.innerText.trim() !== title || !document.querySelector(back) ||
            ![...document.querySelectorAll('canvas')].some(c => c.width && c.height)) return;
        if (!renderedAt) renderedAt = Date.now();
        if (urls.size === 1 && Date.now() - renderedAt >= 1000) return [...urls][0];
      }, 'No verified PDF loaded. Check access or reopen the topic.', 45000);
    } finally { observer.disconnect(); }
  }
  async function handle(m) {
    if (m.type === 'scan') return summary();
    if (m.type === 'resolve') return {url:await resolveFile(m)};
    if (m.type === 'back') {
      if (heading()?.innerText.trim() !== m.title || !document.querySelector(back))
        stop('The viewer changed. Return to the topic.');
      document.querySelector(back).click();
      await until(() => {
        const p = scan();
        return !p.viewer && p.subject === m.subject && p.topic === m.topic && p.files.length;
      }, 'Could not return to the topic.', 12000);
      return {ok:true};
    }
  }
  chrome.runtime.onMessage.addListener((m,s,reply) => {
    handle(m).then(reply, e => reply({error:e.message}));
    return true;
  });
})();
