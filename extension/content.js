(() => {
  const rows = 'article[role="button"][aria-label^="Open: "]';
  const back = 'button[aria-label^="Back to topic"]';
  function pdfTitle(label) {
    const title = label.trim();
    return title && (/\.pdf$/i.test(title) ? title : title + '.pdf');
  }
  function pdfViewer() {
    const viewer = document.querySelector(back)?.closest('.clv2__viewer');
    const body = viewer?.querySelector('.clv2__viewer-body--pdf');
    const heading = viewer?.querySelector('header h2');
    if (body && heading) return {title: pdfTitle(heading.innerText), body};
  }
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const stop = message => { throw new Error(message); };
  const blocked = () => /downloads? (?:are |is )?(?:disabled|not allowed|restricted|blocked)|access denied|permission denied|not authorized|session expired/i.test(document.body.innerText);
  // Only remember titles of Word links identified in this document.
  const known = new Map();
  const key = (subject,topic,title) => JSON.stringify([location.pathname,subject,topic,title]);
  function word() {
    const frames = document.querySelectorAll('main iframe[src^="https://view.officeapps.live.com/op/embed.aspx?"]');
    if (frames.length !== 1 || !document.querySelector(back)) return;
    const frame = frames[0];
    const url = wordSource(frame.src);
    const label = frame.title.trim();
    if (!url || !label || ![...document.querySelectorAll('h2')].some(h=>h.innerText.trim()===label)) return;
    const title = label.replace(/\.docx?$/i,'')+'.'+fileType(url);
    return {title,label,url};
  }
  function scan() {
    const crumbs = document.querySelector('nav[aria-label="Breadcrumb"]')?.innerText
      .split(/\n/).map(label => label.trim()).filter(Boolean) || [];
    const currentWord = word();
    if (currentWord && crumbs[2]) known.set(key(crumbs[1],crumbs[2],currentWord.label),currentWord.title);
    let links = false;
    const files = [...document.querySelectorAll(rows)].flatMap(element => {
      const pdf = /^Open: (.+) — pdf(?: \(not viewed\))?$/i.exec(element.getAttribute('aria-label'));
      const link = /^Open: (.+) — link(?: \(not viewed\))?$/i.exec(element.getAttribute('aria-label'));
      const title = pdf ? pdfTitle(pdf[1]) : link && known.get(key(crumbs[1],crumbs[2],link[1]));
      if (link && !title) links = true;
      return title && element.getClientRects().length && !element.closest('[inert],[aria-disabled="true"],[disabled]')
        ? [{title, element}] : [];
    });
    return {links, current:currentWord?.title || pdfViewer()?.title, subject: crumbs[1], topic: crumbs[2], files, viewer: !!document.querySelector(back)};
  }
  function summary() {
    const {subject,topic,files,viewer,current,links} = scan();
    return {subject,topic,viewer,links,current:viewer ? current : undefined,titles:files.map(f => f.title)};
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
    if (fileType(title)!=='pdf') {
      matches[0].element.click();
      return until(()=>{
        const doc=word();
        if (doc?.title===title) return doc.url;
      }, 'No matching Word document loaded. Check the portal.', 15000);
    }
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
        const viewer = pdfViewer();
        if (viewer?.title !== title || ![...viewer.body.querySelectorAll('canvas')].some(c => c.width && c.height)) return;
        if (!renderedAt) renderedAt = Date.now();
        if (urls.size === 1 && Date.now() - renderedAt >= 1000) return [...urls][0];
      }, 'No verified PDF loaded. Check access or reopen the topic.', 45000);
    } finally { observer.disconnect(); }
  }
  async function handle(m) {
    if (m.type === 'scan') return summary();
    if (m.type === 'currentWord') {
      const page=scan(), doc=word();
      if (blocked() || !doc || doc.title!==m.title || page.subject!==m.subject || page.topic!==m.topic)
        stop('Word document changed or unavailable.');
      return {url:doc.url};
    }
    if (m.type === 'resolve') return {url:await resolveFile(m)};
    if (m.type === 'back') {
      if (scan().current !== m.title || !document.querySelector(back))
        stop('The viewer changed. Return to the topic.');
      document.querySelector(back).click();
      await until(() => {
        const p = scan();
        return !p.viewer && p.subject === m.subject && p.topic === m.topic && p.files.length;
      }, 'Could not return to the topic.', 12000);
      return {ok:true};
    }
  }
  // A generic Link may be an unrelated website. Never open it to discover its type.
  const officeObserver = new MutationObserver(changes=>{
    if (changes.some(c=>c.target.tagName==='IFRAME' ||
      [...c.addedNodes].some(n=>n.nodeType===1 && (n.matches('iframe,h2') || n.querySelector('iframe,h2'))))) {
      if (word()) scan();
    }
  });
  officeObserver.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['src','title']});
  if (word()) scan();
  chrome.runtime.onMessage.addListener((m,s,reply) => {
    handle(m).then(reply, e => reply({error:e.message}));
    return true;
  });
})();
