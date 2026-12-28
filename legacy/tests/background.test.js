import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import init, { CaptureList, pdf_from_response } from '../dist/chromium/wasm/zzz.js'

const portal = 'https://elearning.paruluniversity.ac.in'
const cloud = 'https://storage.googleapis.com'
const object = cloud + '/course/12345678-1234-1234-1234-123456789abc-Week%202.pdf'

function response(url, { tabId = 7, initiator = portal, mime = 'application/pdf', statusCode = 200 } = {}) {
  return { url, tabId, initiator, statusCode, responseHeaders: [{ name: 'Content-Type', value: mime }] }
}

test('the packaged WebAssembly and browser adapter preserve the capture workflow', async (t) => {
  const wasm = await readFile(new URL('../dist/chromium/wasm/zzz_bg.wasm', import.meta.url))
  await init({ module_or_path: wasm })

  const now = Date.UTC(2026, 0, 1)
  const signed = object + '?X-Goog-Signature=fixture&X-Goog-Date=20260101T000000Z&X-Goog-Expires=180'
  const list = new CaptureList([])
  const expiry = now + 180_000
  assert.equal(list.record(pdf_from_response(signed, 200, 'application/octet-stream', now)), true)
  assert.deepEqual(list.snapshot(), [{ id: object, url: signed, filename: 'Week 2.pdf', expiresAt: expiry }])
  assert.equal(pdf_from_response(signed, 200, 'application/pdf', expiry), undefined)
  assert.equal(pdf_from_response(signed, 403, 'application/pdf', now), undefined)
  assert.equal(pdf_from_response(signed, 200, 'image/png', now), undefined)
  assert.equal(pdf_from_response('https://example.org/file.pdf', 200, 'application/pdf', now), undefined)
  list.free()

  const storage = {}
  const notifications = []
  const downloads = []
  const opened = []
  let capture
  let message
  let removed
  let downloadsEnabled = true
  let reads = 0
  let writes = 0
  let rejectWrite = false

  globalThis.chrome = {
    runtime: {
      id: 'test-extension',
      getManifest: () => ({
        permissions: downloadsEnabled ? ['downloads'] : [],
        host_permissions: [portal + '/*', cloud + '/*'],
      }),
      onMessage: { addListener: (listener) => { message = listener } },
      sendMessage: async (event) => { notifications.push(event) },
    },
    tabs: {
      onRemoved: { addListener: (listener) => { removed = listener } },
      get: async () => ({ url: portal }),
      create: async (options) => { opened.push(options) },
    },
    webRequest: {
      onResponseStarted: { addListener: (listener) => { capture = listener } },
    },
    downloads: {
      download: async (options) => { downloads.push(options) },
    },
    storage: {
      session: {
        get: async (key) => {
          reads++
          return { [key]: structuredClone(storage[key]) }
        },
        set: async (entries) => {
          if (rejectWrite) throw new Error('fixture storage failure')
          writes++
          Object.assign(storage, structuredClone(entries))
        },
        remove: async (key) => { delete storage[key] },
      },
    },
  }
  const ask = (action, fields = {}) => new Promise((resolve) => {
    assert.equal(message({ action, tabId: 7, ...fields }, { id: 'test-extension' }, resolve), true)
  })

  t.after(() => { delete globalThis.chrome })
  await import('../dist/chromium/background.js?chromium')
  const oldLink = object + '?X-Goog-Signature=first'
  const newLink = object + '?X-Goog-Signature=renewed'
  capture(response(oldLink))
  capture(response(newLink))
  capture(response(newLink))
  capture(response(portal + '/Handout.pdf'))
  capture(response(cloud + '/private/Other.pdf', { initiator: 'https://example.org' }))
  capture(response(portal + '/Background.pdf', { tabId: -1 }))

  const { pdfs } = await ask('getPDFs')
  assert.deepEqual(pdfs.map(({ filename }) => filename), ['Week 2.pdf', 'Handout.pdf'])
  assert.ok(pdfs.every((pdf) => !Object.hasOwn(pdf, 'url')))
  assert.equal(notifications.length, 1)
  assert.equal(reads, 1)
  assert.equal(writes, 1)
  assert.deepEqual(await ask('getPDFs'), { pdfs })
  assert.equal(reads, 1)
  assert.deepEqual(await ask('getPDFs', { tabId: 8 }), { pdfs: [] })
  assert.equal((await ask('download', { id: 'https://example.org/anything' })).success, false)
  assert.deepEqual(await ask('download', { id: object }), { success: true })
  assert.deepEqual(downloads, [{ url: newLink, filename: 'Week 2.pdf', saveAs: false }])

  rejectWrite = true
  const previousError = console.error
  const errors = []
  console.error = (message) => errors.push(message)
  try {
    capture(response(portal + '/Uncommitted.pdf'))
    assert.deepEqual(await ask('getPDFs'), { pdfs })
    assert.deepEqual(errors, ['zzz could not save a PDF capture'])
  } finally {
    rejectWrite = false
    console.error = previousError
  }

  downloadsEnabled = false
  await import('../dist/chromium/background.js?safari')
  assert.deepEqual(await ask('getPDFs'), { pdfs })
  assert.deepEqual(await ask('download', { id: object }), { success: true })
  assert.deepEqual(opened, [{ url: newLink, active: false }])

  capture(response(portal + '/Before-clear.pdf'))
  const clearing = ask('clearPDFs')
  capture(response(portal + '/After-clear.pdf'))
  assert.deepEqual(await clearing, { ok: true })
  assert.deepEqual((await ask('getPDFs')).pdfs.map(({ filename }) => filename), ['After-clear.pdf'])
  assert.deepEqual(await ask('clearPDFs'), { ok: true })
  assert.deepEqual(await ask('getPDFs'), { pdfs: [] })
  capture(response(oldLink))
  removed(7)
  assert.deepEqual(await ask('getPDFs'), { pdfs: [] })
})
