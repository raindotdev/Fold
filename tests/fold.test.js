import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const cdn = 'https://edorer-elearning-parul-c5bfac.sgp1.cdn.digitaloceanspaces.com/';
const read = file => readFileSync(new URL('../extension/' + file, import.meta.url), 'utf8');

function fixture({ viewer = false, denied = false } = {}) {
  const events = [], downloads = [], delays = [];
  let receive;
  const job = { subject: 'A/B', topic: 'Lab', titles: ['One.pdf', 'Two.pdf'], done: 0 };
  const chrome = {
    runtime: { getURL: file => 'chrome-extension://fold/' + file,
      getPlatformInfo() {}, onMessage: { addListener(handler) { receive = handler; } } },
    action: { setBadgeText() {}, setBadgeBackgroundColor() {} },
    tabs: {
      async sendMessage(_, message) {
        events.push(message.type);
        if (message.type === 'scan') return { ...job, viewer, current: job.titles[0] };
        if (message.type === 'resolve') return { url: cdn + message.title };
        viewer = false;
        return { ok: true };
      },
    },
    downloads: {
      download: async info => downloads.push(info),
      search: async () => [denied
        ? { state: 'interrupted', error: 'SERVER_FORBIDDEN' }
        : { state: 'complete', mime: 'application/pdf', fileSize: 23 }],
    },
  };
  const context = vm.createContext({
    chrome, URL, importScripts() {}, setInterval, clearInterval,
    setTimeout(fn, ms) { delays.push(ms); setImmediate(fn); },
  });
  vm.runInContext(read('rules.js') + '\n' + read('background.js'), context);
  return { context, events, downloads, delays, job, receive };
}

test('Fold limits permissions, file addresses and paths', () => {
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['downloads']);
  const { context } = fixture();
  for (const path of ['a.pdf?x=1', '../a.pdf', 'a.pdf#x', 'a.exe']) {
    assert.equal(context.allowedPDF(cdn + path), false);
  }
  assert.equal(context.allowedPDF(cdn.replace('.com/', '.com.example/') + 'a.pdf'), false);
  assert.equal(context.savePath('../Math', 'CON.pdf'), 'Uni/_Math/_CON.pdf');
});

test('Fold recognizes PDF display names without file extensions in the topic and viewer', async () => {
  let viewerOpen = false;
  let reply;
  const row = label => ({ getAttribute: () => label, getClientRects: () => [{}], closest: () => null });
  const rows = [
    row('Open: Unit  1 — pdf (not viewed)'), row('Open: Notes.PDF — pdf'),
    row('Open: Unit 2 — link'), row('Open: Slides.pptx — presentation'),
    row('Open: Lab  Notes.docx — document'), row('Open: Exam.pdf — document'),
    row('Open: Manual — pdf'), row('Open: Manual — pdf'), row('Open: Site — link'),
    row('Open: Work.docx — pdf'), row('Open: Outcomes — document'),
  ];
  const heading = { innerText: 'Unit 1' };
  const pdfBody = { querySelector: () => null };
  const position = { innerText: '1 / 11' };
  const viewer = {
    querySelector: selector => ({ 'header h2': heading, '.clv2__viewer-body--pdf': pdfBody,
      '.clv2__viewer-count': position })[selector],
  };
  const back = { closest: selector => selector === '.clv2__viewer' ? viewer : null };
  const context = vm.createContext({
    chrome: { runtime: { onMessage: { addListener: listener => { reply = listener; } } } },
    document: {
      body: {},
      createElement: () => ({append() {}, setAttribute() {}, addEventListener() {}}),
      createElementNS: () => ({append() {}, setAttribute() {}}),
      addEventListener() {},
      querySelector: selector => ({
        'nav[aria-label="Breadcrumb"]': { innerText: 'Subjects\nMAD\nPPTs' },
        'button[aria-label^="Back to topic"]': viewerOpen ? back : null,
      })[selector],
      querySelectorAll: selector => selector.startsWith('article') ? (viewerOpen ? [] : rows)
        : selector === 'h2' && viewerOpen ? [heading] : [],
    },
    location: { pathname: '/classrooms/test/student' },
    requestAnimationFrame() {},
    MutationObserver: class { observe() {} },
    PerformanceObserver: class { observe() {} },
  });
  vm.runInContext(read('rules.js') + '\n' + read('content.js'), context);
  const scan = () => new Promise(resolve => reply({ type: 'scan' }, {}, resolve));
  const topic = await scan();
  assert.deepEqual(Array.from(topic.titles), [
    'Unit 1.pdf', 'Notes.PDF', 'Slides.pptx', 'Lab Notes.docx', 'Exam.pdf',
    'Manual (item 7).pdf', 'Manual (item 8).pdf', 'Work.docx', 'Outcomes.docx',
  ]);
  assert.equal(topic.links, true);
  viewerOpen = true;
  const pdf = await scan();
  assert.equal(pdf.viewer, true);
  assert.equal(pdf.current, 'Unit 1.pdf');
  heading.innerText = 'Unit 2';
  position.innerText = '3 / 11';
  await scan();
  heading.innerText = 'Outcomes';
  position.innerText = '11 / 11';
  assert.equal((await scan()).current, 'Outcomes.pdf');
  viewerOpen = false;
  const refreshed = await scan();
  assert.equal(refreshed.titles[2], 'Unit 2.pdf');
  assert.equal(refreshed.titles.at(-1), 'Outcomes.pdf');
});

test('A missing portal file is reported without dropping the next selection', async () => {
  const {context, job, downloads} = fixture();
  const send = context.chrome.tabs.sendMessage;
  context.chrome.tabs.sendMessage = async (tab, m) => m.type === 'resolve' && m.title === 'One.pdf'
    ? {missing: true} : send(tab, m);
  await context.run(job);
  assert.equal(job.done, 1);
  assert.equal(downloads[0].filename, 'Uni/A_B/Two.pdf');
  assert.deepEqual(Array.from(job.missing), ['One.pdf']);
  assert.match(job.error, /One\.pdf/);
});

test('PowerPoint originals require an approved Office embed and matching MIME', () => {
  const {context:c} = fixture();
  const url = cdn + 'Unit.pptx';
  const wrap = file => 'https://view.officeapps.live.com/op/embed.aspx?src=' + encodeURIComponent(file);
  assert.equal(c.officeSource(wrap(url)), url);
  assert.equal(c.officeSource(wrap(cdn + 'Unit.pptm')), undefined);
  assert.equal(c.officeSource(wrap(url + '?signed')), undefined);
  assert.equal(c.validMime('pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'), true);
  assert.equal(c.validMime('pptx', 'application/pdf'), false);
});

test('Fold saves files sequentially with a delay', async () => {
  const { context, events, downloads, delays, job } = fixture();
  await context.run(job);
  assert.equal(job.done, 2);
  assert.equal(downloads[1].filename, 'Uni/A_B/Two.pdf');
  assert.deepEqual(events, ['scan', 'resolve', 'back', 'resolve', 'back']);
  assert.equal(delays.length, 1);
  assert.ok(delays[0] >= 1000 && delays[0] <= 2000);
});

test('Fold reopens the selected viewer file and stops on access denial', async () => {
  const { context, events, downloads, job } = fixture({ viewer: true, denied: true });
  await context.run(job);
  assert.deepEqual(events, ['scan', 'back', 'scan', 'resolve']);
  assert.equal(downloads.length, 1);
  assert.match(job.error, /FORBIDDEN/);
  assert.equal(job.done, 0);
});

test('Fold accepts unsigned Word originals inside verified Office embeds only', () => {
  const {context:c} = fixture();
  const wrap = file => 'https://view.officeapps.live.com/op/embed.aspx?src='+encodeURIComponent(file);
  for (const type of ['doc','docx']) {
    const src=cdn+'Study%20notes.'+type;
    assert.equal(c.officeSource(wrap(src)),src);
    assert.equal(c.savePath('Class', 'Week:1.'+type), 'Uni/Class/Week_1.'+type);
    assert.equal(c.officeSource(wrap(src+'?x=1')),undefined);
    assert.equal(c.officeSource(wrap(src).replace('.live.com','.live.com.example')),undefined);
    assert.equal(c.validMime(type,'text/html'),false);
  }
  assert.equal(c.officeSource(wrap('https://example.org/x.docx')),undefined);
  assert.equal(c.officeSource(wrap(cdn+'x.docm')),undefined);
  assert.equal(c.officeSource(wrap(cdn+'x.pdf')),undefined);
});

test('Word viewer saves the original without reopening an external viewer', async () => {
  const {context:c, job, downloads} = fixture();
  job.titles=['Worksheet.docx'];
  c.chrome.tabs.sendMessage=async (_,m) => {
    if(m.type==='scan') return {...job,viewer:true,current:job.titles[0]};
    assert.equal(m.type,'currentOffice');
    return {url:cdn+'weekly.docx'};
  };
  c.chrome.downloads.search=async()=>[{state:'complete',mime:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',fileSize:6000}];
  await c.run(job);
  assert.equal(job.done,1);
  assert.equal(downloads[0].filename,'Uni/A_B/Worksheet.docx');
  await assert.rejects(c.save(cdn+'x.pdf','Uni/Test/x.docx'));
});

test('In-page downloads resolve the selected viewer in the sender tab and never navigate', async () => {
  const {context, downloads, receive} = fixture();
  const calls = [];
  context.chrome.tabs.sendMessage = async (tab, message) => {
    calls.push([tab, message.type, message.selection]);
    return {url:cdn+'unit.pdf', title:'Unit 2.pdf', subject:'Math'};
  };
  const sender = {url:'https://elearning.paruluniversity.ac.in/classrooms/test/student', tab:{id:17}, frameId:0};
  const message = {type:'downloadViewer', selection:2};
  assert.equal(receive(message, {...sender, frameId:1}, () => assert.fail()), undefined);
  assert.equal(receive(message, {...sender, url:'https://example.org'}, () => assert.fail()), undefined);
  const answer = await new Promise((resolve, reject) => {
    if (receive(message, sender, resolve) !== true) reject(Error('No in-page download handler'));
  });
  assert.equal(answer.ok, true);
  assert.deepEqual(calls, [[17, 'viewerDownloadSource', 2]]);
  assert.equal(downloads[0].filename, 'Uni/Math/Unit 2.pdf');
});

test('The guide opens once per profile and stays available on demand', () => {
  const storage = new Map();
  function launch() {
    const nodes = new Map();
    const get = id => {
      if (!nodes.has(id)) nodes.set(id, {hidden:id==='guide', focus() {}, setAttribute() {}});
      return nodes.get(id);
    };
    const document = {getElementById:get, querySelector:get, addEventListener() {}};
    vm.runInNewContext(read('popup.js'), {
      document, window:{scrollTo() {}}, chrome:{tabs:{query:()=>new Promise(()=>{})}},
      localStorage:{getItem:key=>storage.get(key), setItem:(key,value)=>storage.set(key,value)},
    });
    return get;
  }
  const first = launch();
  assert.equal(first('guide').hidden, false);
  assert.equal(first('main').hidden, true);
  first('help').onclick();
  assert.equal(first('main').hidden, false);
  const next = launch();
  assert.equal(next('guide').hidden, true);
  next('help').onclick();
  assert.equal(next('guide').hidden, false);
});

test('Repository and creator links use exact destinations and isolate the new tab', () => {
  const popup = read('popup.html');
  assert.match(popup.replace(/<[^>]+>/g, ''), /Made by Shashi\./);
  const links = [...popup.matchAll(/<a href="([^"]+)"([^>]*)>/g)];
  assert.deepEqual(links.map(link => link[1]), [
    'https://github.com/raindotdev/Fold', 'https://www.instagram.com/kysez/',
    'https://www.linkedin.com/in/kysez/', 'https://x.com/raindotdev'
  ]);
  for (const [, , attributes] of links) {
    assert.match(attributes, /rel="noopener noreferrer"/);
    assert.match(attributes, /aria-label="/);
  }
});
