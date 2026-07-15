import './styles.css'
import { APP_CONFIG } from './config'
import { createStopwatchController } from './app/controller'
import { createStopwatchView } from './app/view'
import { createLocalStorageRepository } from './stopwatch/storage'

const root = document.querySelector<HTMLElement>('#app')
if (!root) throw new Error('Missing #app root')

const unavailableStorage = (): Storage => {
  const fail = (): never => { throw new DOMException('Storage is unavailable', 'SecurityError') }
  return {
    length: 0,
    clear: fail,
    getItem: fail,
    key: fail,
    removeItem: fail,
    setItem: fail,
  }
}

const browserStorage = (() => {
  try {
    return window.localStorage
  } catch {
    return unavailableStorage()
  }
})()

const fullscreenAvailable = (() => {
  try {
    return document.fullscreenEnabled === true
      && typeof root.requestFullscreen === 'function'
      && typeof document.exitFullscreen === 'function'
  } catch {
    return false
  }
})()

const embed = new URLSearchParams(window.location.search).get('embed') === '1'
const view = createStopwatchView(root, { brandName: APP_CONFIG.brandName, logoUrl: APP_CONFIG.logoUrl, embed })

const controller = createStopwatchController({
  view,
  repository: createLocalStorageRepository(browserStorage, APP_CONFIG.storageKey),
  clock: { now: () => ({ monotonicMs: performance.now(), epochMs: Date.now() }) },
  animation: { request: (callback) => requestAnimationFrame(callback), cancel: (id) => cancelAnimationFrame(id) },
  fullscreen: {
    available: fullscreenAvailable,
    async toggle(target) {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await target.requestFullscreen()
    },
  },
})

controller.start()
window.addEventListener('pagehide', (event) => {
  controller.checkpoint()
  if (!event.persisted) controller.destroy()
})
