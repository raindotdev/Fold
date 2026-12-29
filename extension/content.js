(() => {
  const rows = 'article[role="button"][aria-label^="Open: "]';
  const back = 'button[aria-label^="Back to topic"]';
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const stop = message => { throw new Error(message); };
  const blocked = () => /downloads? (?:are |is )?(?:disabled|not allowed|restricted|blocked)|access denied|permission denied|not authorized|session expired/i.test(document.body.innerText);
  const normalize = label => label.trim().replace(/\s+/g, ' ');
  const known = new Map();
  const key = (subject,topic,label,index) => JSON.stringify([location.pathname,subject,topic,label,index]);
  const defaults = {pdf:'pdf', document:'docx', presentation:'pptx'};
  function filename(label, type, suffix = '') {
    const ext = fileType(label);
    const base = ext ? label.slice(0, -ext.length-1) : label;
    return base + suffix + (ext === type ? label.slice(base.length) : '.' + type);
  }
  function viewerFile() {
    const viewer = document.querySelector(back)?.closest('.clv2__viewer');
    const label = normalize(viewer?.querySelector('header h2')?.innerText || '');
    if (!label) return;
    const position = viewer.querySelector('.clv2__viewer-count')?.innerText.match(/^(\d+)\s*\/\s*(\d+)$/);
    const item = {label, index:Number(position?.[1]), count:Number(position?.[2])};
    if (viewer.querySelector('.clv2__content-empty')?.innerText.trim() === 'No content URL.')
      return {...item, missing:true};
    const frame = viewer.querySelector('.clv2__viewer-body--office iframe');
    if (frame && normalize(frame.title) === label) {
      const url = officeSource(frame.src);
      if (url) return {...item, url, type:fileType(url)};
    }
    const body = viewer.querySelector('.clv2__viewer-body--pdf');
    if (!body) return;
    // The portal sometimes renders a Word original in its PDF error panel.
    const link = body.querySelector('.clv2__viewer-body--link a.clv2__viewer-link-btn');
    if (link && allowedSource(link.href) && fileType(link.href) !== 'pdf')
      return {...item, url:link.href, type:fileType(link.href)};
    return {...item, type:'pdf', body};
  }
  function scan() {
    const crumbs = document.querySelector('nav[aria-label="Breadcrumb"]')?.innerText
      .split(/\n/).map(normalize).filter(Boolean) || [];
    const [,subject,topic] = crumbs;
    const current = viewerFile();
    if (current?.type && current.index && subject && topic)
      known.set(key(subject,topic,current.label,current.index),current.type);
    let links = false;
    const elements = [...document.querySelectorAll(rows)];
    const files = [];
    const counts = new Map();
    for (const [i,element] of elements.entries()) {
      const match = /^Open: (.+) — (pdf|document|presentation|link)(?: \(not viewed\))?$/i.exec(element.getAttribute('aria-label'));
      if (!match || !element.getClientRects().length || element.closest('[inert],[aria-disabled="true"],[disabled]')) continue;
      const label = normalize(match[1]), kind = match[2].toLowerCase();
      if (!label) continue;
      // A generic Link may be a website. Only include it after the user opened a document viewer.
      const verified = known.get(key(subject,topic,label,i+1));
      const type = verified || (kind !== 'link' && (fileType(label) || defaults[kind]));
      if (!type) { links = true; continue; }
      const title = filename(label,type);
      counts.set(title,(counts.get(title) || 0)+1);
      files.push({element,label,type,title,index:i+1,count:elements.length});
    }
    for (const file of files) {
      if (counts.get(file.title) > 1) {
        file.suffix = ` (item ${file.index})`;
        file.title = filename(file.label,file.type,file.suffix);
      }
    }
    return {subject,topic,files,links,viewer:!!document.querySelector(back),current};
  }
  function summary() {
    const {subject,topic,files,viewer,current,links} = scan();
    const nativeDownload = !!document.querySelector('main article[aria-label^="Download: "]');
    return {subject,topic,viewer,links,nativeDownload,missing:current?.missing,
      current:current?.type && filename(current.label,current.type),titles:files.map(f => f.title)};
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
  function matchesViewer(file, current) {
    return current?.label === file.label && (!file.suffix ||
      (current.index === file.index && current.count === file.count));
  }
  let opened;
  async function resolveFile({subject,topic,title}) {
    const page = scan();
    if (page.subject !== subject || page.topic !== topic || page.viewer || blocked())
      stop('Topic changed or access restricted. Check the portal.');
    const matches = page.files.filter(f => f.title === title);
    if (matches.length !== 1) stop('File missing or duplicate title. Open this file manually.');
    const file = matches[0];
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
      file.element.click();
      const result = await until(() => {
        if (denied) stop('The file server refused the request. Queue stopped.');
        if (urls.size > 1) stop('Several PDFs loaded together. Unable to identify the selected file.');
        const current = viewerFile();
        if (!matchesViewer(file,current)) return;
        if (current.missing) return {missing:true};
        const name = filename(file.label,current.type,file.suffix);
        if (current.url) return {url:current.url,name};
        if (![...current.body.querySelectorAll('canvas')].some(c => c.width && c.height)) return;
        if (!renderedAt) renderedAt = Date.now();
        if (urls.size === 1 && Date.now() - renderedAt >= 1000) return {url:[...urls][0],name};
      }, 'No verified document loaded. Check access or reopen the topic.', 45000);
      opened = {title, label:file.label, index:file.index, count:file.count, suffix:file.suffix};
      return result;
    } finally { observer.disconnect(); }
  }
  async function handle(m) {
    if (m.type === 'scan') return summary();
    if (m.type === 'currentOffice') {
      const page = scan(), doc = page.current;
      if (blocked() || !doc?.url || filename(doc.label,doc.type) !== m.title || page.subject !== m.subject || page.topic !== m.topic)
        stop('Office document changed or unavailable.');
      return {url:doc.url};
    }
    if (m.type === 'resolve') return resolveFile(m);
    if (m.type === 'back') {
      const page = scan(), doc = page.current;
      const expected = opened?.title === m.title ? matchesViewer(opened,doc) :
        doc?.type && filename(doc.label,doc.type) === m.title;
      if (!expected || !page.viewer || page.subject !== m.subject || page.topic !== m.topic)
        stop('The viewer changed. Return to the topic.');
      opened = undefined;
      document.querySelector(back).click();
      return until(() => {
        const p = scan();
        if (p.viewer || p.subject !== m.subject || p.topic !== m.topic || !p.files.length) return;
        const selected = p.files.find(f => f.suffix && matchesViewer(f,doc));
        return {ok:true,title:selected?.title};
      }, 'Could not return to the topic.', 12000);
    }
  }
  const viewerObserver = new MutationObserver(changes => {
    if (changes.some(c => c.target.tagName === 'IFRAME' || [...c.addedNodes].some(n =>
      n.nodeType === 1 && (n.matches('iframe,h2,.clv2__viewer-body') || n.querySelector('iframe,h2,.clv2__viewer-body'))))) {
      if (document.querySelector(back)) scan();
    }
  });
  viewerObserver.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['src','title']});
  if (document.querySelector(back)) scan();
  chrome.runtime.onMessage.addListener((m,s,reply) => {
    handle(m).then(reply, e => reply({error:e.message}));
    return true;
  });
})();
