import init, { start_popup } from '../wasm/zzz.js'

const api = globalThis.browser ?? globalThis.chrome

try {
  await init()
  start_popup(
    api.runtime.getManifest().permissions.includes('downloads'),
    (message) => api.runtime.sendMessage(message),
    async () => {
      const [tab] = await api.tabs.query({ active: true, currentWindow: true })
      return tab?.id
    },
    (listener) => api.runtime.onMessage.addListener(listener),
  )
} catch {
  document.getElementById('statusText').textContent = 'Unavailable'
  document.getElementById('notice').classList.add('error')
  document.getElementById('notice').textContent = 'Could not start zzz. Reopen the popup to try again.'
}
