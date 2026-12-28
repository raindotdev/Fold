import init, { CaptureList, Source, is_portal_url, pdf_from_response, response_source } from './wasm/zzz.js'

const api = globalThis.browser ?? globalThis.chrome
const session = api.storage.session
const manifest = api.runtime.getManifest()
const canDownload = manifest.permissions.includes('downloads')
const ready = init()
ready.catch(() => console.error('zzz could not start the PDF engine'))

const cache = new Map()
const queues = new Map()
const captureBatches = new Map()

function enqueue(tabId, operation) {
  // Each tab owns one storage key, so only operations for that tab need ordering.
  const next = (queues.get(tabId) ?? Promise.resolve()).catch(() => {}).then(operation)
  queues.set(tabId, next)
  const release = () => {
    if (queues.get(tabId) === next) queues.delete(tabId)
  }
  next.then(release, release)
  return next
}

function tabKey(tabId) {
  return `pdfs:${tabId}`
}

function forget(tabId) {
  cache.get(tabId)?.free()
  cache.delete(tabId)
}

async function listFor(tabId) {
  if (!cache.has(tabId)) {
    await ready
    const key = tabKey(tabId)
    const snapshot = (await session.get(key))[key] ?? []
    cache.set(tabId, new CaptureList(snapshot))
  }
  return cache.get(tabId)
}

async function persist(tabId, list) {
  const key = tabKey(tabId)
  try {
    const snapshot = list.snapshot()
    if (snapshot.length) await session.set({ [key]: snapshot })
    else await session.remove(key)
  } catch (error) {
    forget(tabId)
    throw error
  }
}

async function clear(tabId) {
  await session.remove(tabKey(tabId))
  forget(tabId)
}

async function allowedSource(details) {
  const source = response_source(
    details.type === 'main_frame', details.url, details.documentUrl, details.initiator, details.originUrl,
  )
  if (source !== Source.CheckTab) return source === Source.Portal
  const tab = await api.tabs.get(details.tabId).catch(() => null)
  return Boolean(tab?.url && is_portal_url(tab.url))
}

async function saveBatch(tabId, batch) {
  let list
  let changed = false
  let expired = false
  try {
    await ready
    for (const { details, mime } of batch) {
      if (!(await allowedSource(details))) continue
      const now = Date.now()
      const capture = pdf_from_response(details.url, details.statusCode, mime, now)
      if (!capture) continue

      try {
        list ??= await listFor(tabId)
      } catch (error) {
        capture.free()
        throw error
      }
      expired = list.prune(now) || expired
      changed = list.record(capture) || changed
    }
  } catch (error) {
    if (list) forget(tabId)
    throw error
  } finally {
    if (captureBatches.get(tabId) === batch) captureBatches.delete(tabId)
  }
  if (expired || changed) await persist(tabId, list)
  if (changed) api.runtime.sendMessage({ action: 'pdfCaptured', tabId }).catch(() => {})
}

api.webRequest.onResponseStarted.addListener((details) => {
  if (details.tabId < 0 || details.statusCode < 200 || details.statusCode >= 300) return
  const mime = details.responseHeaders
    ?.find(({ name }) => name.toLowerCase() === 'content-type')
    ?.value?.split(';', 1)[0].trim().toLowerCase()
  if (mime !== 'application/pdf' && mime !== 'application/octet-stream') return

  const { tabId } = details
  const pending = captureBatches.get(tabId)
  if (pending) {
    pending.push({ details, mime })
    return
  }
  const batch = [{ details, mime }]
  captureBatches.set(tabId, batch)
  enqueue(tabId, () => saveBatch(tabId, batch))
    .catch(() => console.error('zzz could not save a PDF capture'))
}, { urls: manifest.host_permissions }, ['responseHeaders'])

api.tabs.onRemoved.addListener((tabId) => {
  captureBatches.delete(tabId)
  enqueue(tabId, () => clear(tabId)).catch(() => console.error('zzz could not clear a closed tab'))
})

api.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== api.runtime.id || !Number.isInteger(message?.tabId) || message.tabId < 0) return
  const { action, tabId, id } = message
  if (!['getPDFs', 'clearPDFs', 'download'].includes(action)) return

  // Later captures must queue after this message, even if the old batch is still running.
  captureBatches.delete(tabId)
  enqueue(tabId, async () => {
    if (action === 'clearPDFs') {
      await clear(tabId)
      return { ok: true }
    }

    const list = await listFor(tabId)
    if (list.prune(Date.now())) await persist(tabId, list)
    if (action === 'getPDFs') return { pdfs: list.summaries() }

    const pdf = typeof id === 'string' ? list.download(id) : null
    if (!pdf) return { success: false, error: 'Reopen the PDF to refresh its link.' }

    try {
      if (canDownload) await api.downloads.download({ url: pdf.url, filename: pdf.filename, saveAs: false })
      else await api.tabs.create({ url: pdf.url, active: false })
      return { success: true }
    } catch {
      return { success: false, error: 'Could not save this PDF. Reopen it and retry.' }
    }
  }).then(respond, () => respond({ error: 'Could not read the PDF list. Try again.' }))

  return true
})
