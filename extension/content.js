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
  function viewerFile(viewer = document.querySelector(back)?.closest('.clv2__viewer')) {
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
  function classroom() {
    const [,subject,topic] = document.querySelector('nav[aria-label="Breadcrumb"]')?.innerText
      .split(/\n/).map(normalize).filter(Boolean) || [];
    return {subject,topic};
  }
  function scan() {
    const {subject,topic} = classroom();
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
    if (m.type === 'viewerDownloadSource') return viewerDownloadSource(m.selection);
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

  let viewerSelection, navigation, selectionId = 0;
  function currentViewer() {
    const element = document.querySelector(back)?.closest('.clv2__viewer');
    if (!element) return;
    const {subject,topic} = classroom(), file = viewerFile(element);
    if (!file?.type || !subject || !topic) return;
    return {element,file,subject,key:JSON.stringify([location.pathname,subject,topic,file.label,file.index])};
  }
  function sameViewer(a,b) {
    return a && b && a.element === b.element && a.key === b.key;
  }
  function pdfCanvases(file) {
    return [...file?.body?.querySelectorAll('canvas') || []];
  }
  function viewerDownloadSource(id) {
    const current = currentViewer(), selected = viewerSelection;
    if (navigation || !sameViewer(selected,current) || selected.id !== id || blocked())
      stop('This file is no longer available to download.');
    const {file,subject} = current;
    let url = file.url;
    if (url && url === selected.previousURL) stop('Waiting for the current document.');
    if (!url && file.type === 'pdf' && selected.started !== undefined && !selected.pdfAmbiguous) {
      // The portal renders PDFs into canvases without exposing their source in the DOM.
      const resources = performance.getEntriesByType('resource').filter(entry =>
        entry.startTime >= selected.started && entry.initiatorType === 'fetch' && entry.name.startsWith(cdnOrigin + '/'));
      const pdfs = resources.filter(entry => allowedPDF(entry.name) && [200,206].includes(entry.responseStatus));
      const urls = new Set(pdfs.map(entry => entry.name));
      if (resources.some(entry => entry.responseStatus >= 400) || urls.size !== 1 ||
          !pdfCanvases(file).some(canvas => !selected.previousCanvases.has(canvas) && canvas.width && canvas.height) ||
          pdfs.some(entry => performance.now() - entry.responseEnd < 1000))
        stop('Fold could not verify this PDF.');
      [url] = urls;
    }
    if (!url) stop('Fold could not verify this file.');
    return {url,subject,title:filename(file.label,file.type)};
  }
  function installViewerDownload() {
    const toolbar = document.createElement('div');
    toolbar.className = 'fold-viewer-download';
    const button = document.createElement('button');
    button.type = 'button';
    const icon = document.createElementNS('http://www.w3.org/2000/svg','svg');
    icon.setAttribute('viewBox','0 0 24 24');
    icon.setAttribute('aria-hidden','true');
    const path = document.createElementNS(icon.namespaceURI,'path');
    path.setAttribute('d','M12 3v12m-5-5 5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4');
    icon.append(path);
    const label = document.createElement('span');
    const status = document.createElement('span');
    status.setAttribute('role','status');
    button.append(icon,label);
    toolbar.append(status,button);
    let pending = false, frame, timer;
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    function update() {
      frame = undefined;
      clearTimeout(timer);
      const current = currentViewer();
      if (!current) {
        viewerSelection = undefined;
        toolbar.remove();
        return;
      }
      if (!sameViewer(viewerSelection,current)) {
        const mark = navigation && performance.now() - navigation.started < 2000 ? navigation : undefined;
        viewerSelection = {...current,...mark,id:++selectionId};
        navigation = undefined;
        status.textContent = '';
      }
      if (toolbar.nextElementSibling !== current.element) current.element.before(toolbar);
      const type = current.file.type.toUpperCase();
      const text = pending ? 'Saving…' : `Download ${type}`;
      if (label.textContent !== text) label.textContent = text;
      let ready = false;
      try { ready = !!viewerDownloadSource(viewerSelection.id); } catch {}
      const disabled = String(pending || !ready);
      if (button.getAttribute('aria-disabled') !== disabled) button.setAttribute('aria-disabled',disabled);
      if ((!ready && viewerSelection.started !== undefined && performance.now() - viewerSelection.started < 45000) || navigation)
        timer = setTimeout(() => { if (navigation && performance.now() - navigation.started >= 2000) navigation = undefined; schedule(); },250);
    }
    function markNavigation(event) {
      if (!event.isTrusted) return;
      const row = event.target.closest?.(rows);
      if (event.type === 'keydown' && (!row || event.repeat || !['Enter',' '].includes(event.key))) return;
      if (!row) {
        const control = event.target.closest?.('button');
        if (!control?.closest('.clv2__viewer') || !/\b(prev(?:ious)?|next)\b/i.test(
          `${control.getAttribute('aria-label') || ''} ${control.textContent}`)) return;
      }
      const previous = currentViewer()?.file;
      const previousCanvases = new Set(pdfCanvases(previous));
      const pdfAmbiguous = !!navigation || (previous?.type === 'pdf' &&
        ![...previousCanvases].some(canvas => canvas.width && canvas.height));
      if (viewerSelection) viewerSelection.started = undefined;
      navigation = {started:performance.now(),previousURL:previous?.url,previousCanvases,pdfAmbiguous};
      schedule();
    }
    document.addEventListener('click',markNavigation,true);
    document.addEventListener('keydown',markNavigation,true);
    button.addEventListener('click', async event => {
      if (!event.isTrusted || pending || button.getAttribute('aria-disabled') === 'true') return;
      const selection = viewerSelection.id;
      pending = true;
      status.textContent = '';
      schedule();
      const result = await chrome.runtime.sendMessage({type:'downloadViewer',selection}).catch(() => null);
      pending = false;
      if (viewerSelection?.id === selection) status.textContent = result?.ok ? 'Saved to Downloads' :
        (result?.error || 'Download failed. Try again.');
      schedule();
    });
    new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,
      attributeFilter:['src','title','href','width','height']});
    new PerformanceObserver(list => {
      if (viewerSelection && list.getEntries().some(entry => entry.name.startsWith(cdnOrigin + '/'))) schedule();
    }).observe({entryTypes:['resource']});
    schedule();
  }
  installViewerDownload();
  chrome.runtime.onMessage.addListener((m,s,reply) => {
    handle(m).then(reply, e => reply({error:e.message}));
    return true;
  });
})();
