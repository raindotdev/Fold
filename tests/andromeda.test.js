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

test('Andromeda limits permissions, file addresses and paths', () => {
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

test('Andromeda saves files sequentially with a delay', async () => {
  const { context, events, downloads, delays, job } = fixture();
  await context.run(job);
  assert.equal(job.done, 2);
  assert.equal(downloads[1].filename, 'Uni/A_B/Two.pdf');
  assert.deepEqual(events, ['scan', 'resolve', 'back', 'resolve', 'back']);
  assert.equal(delays.length, 1);
  assert.ok(delays[0] >= 1000 && delays[0] <= 2000);
});

test('Andromeda reopens the selected viewer file and stops on access denial', async () => {
  const { context, events, downloads, job } = fixture({ viewer: true, denied: true });
  await context.run(job);
  assert.deepEqual(events, ['scan', 'back', 'scan', 'resolve']);
  assert.equal(downloads.length, 1);
  assert.match(job.error, /FORBIDDEN/);
  assert.equal(job.done, 0);
});
