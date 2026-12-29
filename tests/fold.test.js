import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const cdn = 'https://edorer-elearning-parul-c5bfac.sgp1.cdn.digitaloceanspaces.com/';
const read = file => readFileSync(new URL('../extension/' + file, import.meta.url), 'utf8');

function fixture({ viewer = false, denied = false } = {}) {
  const events = [], downloads = [], delays = [];
  const job = { subject: 'A/B', topic: 'Lab', titles: ['One.pdf', 'Two.pdf'], done: 0 };
  const chrome = {
    runtime: { onMessage: { addListener() {} } },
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
  return { context, events, downloads, delays, job };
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
  const rows = [row('Open: Unit 1 — pdf (not viewed)'), row('Open: Notes.PDF — pdf'), row('Open: Unit 2 — link')];
  const heading = { innerText: 'Unit 1' };
  const pdfBody = {};
  const viewer = {
    querySelector: selector => ({ 'header h2': heading, '.clv2__viewer-body--pdf': pdfBody })[selector],
  };
  const back = { closest: selector => selector === '.clv2__viewer' ? viewer : null };
  const context = vm.createContext({
    chrome: { runtime: { onMessage: { addListener: listener => { reply = listener; } } } },
    document: {
      body: {},
      querySelector: selector => ({
        'nav[aria-label="Breadcrumb"]': { innerText: 'Subjects\nMAD\nPPTs' },
        'button[aria-label^="Back to topic"]': viewerOpen ? back : null,
      })[selector],
      querySelectorAll: selector => selector.startsWith('article') ? (viewerOpen ? [] : rows)
        : selector === 'h2' && viewerOpen ? [heading] : [],
    },
    location: { pathname: '/classrooms/test/student' },
    MutationObserver: class { observe() {} },
  });
  vm.runInContext(read('content.js'), context);
  const scan = () => new Promise(resolve => reply({ type: 'scan' }, {}, resolve));
  const topic = await scan();
  assert.deepEqual(Array.from(topic.titles), ['Unit 1.pdf', 'Notes.PDF']);
  assert.equal(topic.links, true);
  viewerOpen = true;
  const pdf = await scan();
  assert.equal(pdf.viewer, true);
  assert.equal(pdf.current, 'Unit 1.pdf');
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
    assert.equal(c.wordSource(wrap(src)),src);
    assert.equal(c.savePath('Class', 'Week:1.'+type), 'Uni/Class/Week_1.'+type);
    assert.equal(c.wordSource(wrap(src+'?x=1')),undefined);
    assert.equal(c.wordSource(wrap(src).replace('.live.com','.live.com.example')),undefined);
    assert.equal(c.validMime(type,'text/html'),false);
  }
  assert.equal(c.wordSource(wrap('https://example.org/x.docx')),undefined);
  assert.equal(c.wordSource(wrap(cdn+'x.docm')),undefined);
  assert.equal(c.wordSource(wrap(cdn+'x.pdf')),undefined);
});

test('Word viewer saves the original without reopening an external viewer', async () => {
  const {context:c, job, downloads} = fixture();
  job.titles=['Worksheet.docx'];
  c.chrome.tabs.sendMessage=async (_,m) => {
    if(m.type==='scan') return {...job,viewer:true,current:job.titles[0]};
    assert.equal(m.type,'currentWord');
    return {url:cdn+'weekly.docx'};
  };
  c.chrome.downloads.search=async()=>[{state:'complete',mime:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',fileSize:6000}];
  await c.run(job);
  assert.equal(job.done,1);
  assert.equal(downloads[0].filename,'Uni/A_B/Worksheet.docx');
  await assert.rejects(c.save(cdn+'x.pdf','Uni/Test/x.docx'));
});

test('Shashi profile links use exact destinations and isolate the new tab', () => {
  const popup = read('popup.html');
  assert.match(popup.replace(/<[^>]+>/g, ''), /Made by Shashi\./);
  const links = [...popup.matchAll(/<a href="([^"]+)"([^>]*)>/g)];
  assert.deepEqual(links.map(link => link[1]), [
    'https://www.instagram.com/kysez/', 'https://www.linkedin.com/in/kysez/', 'https://x.com/raindotdev'
  ]);
  for (const [, , attributes] of links) {
    assert.match(attributes, /rel="noopener noreferrer"/);
    assert.match(attributes, /aria-label="/);
  }
});
