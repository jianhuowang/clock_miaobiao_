import { afterEach, describe, expect, it, vi } from 'vitest'
import { APP_CONFIG } from './config'

const localStorageDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage')
const fullscreenEnabledDescriptor = Object.getOwnPropertyDescriptor(document, 'fullscreenEnabled')
const exitFullscreenDescriptor = Object.getOwnPropertyDescriptor(document, 'exitFullscreen')
const importEntry = () => {
  const entryModule = './main'
  return import(/* @vite-ignore */ entryModule)
}

describe('browser entry point', () => {
  afterEach(() => {
    window.dispatchEvent(new Event('pagehide'))
    if (localStorageDescriptor !== undefined) Object.defineProperty(window, 'localStorage', localStorageDescriptor)
    if (fullscreenEnabledDescriptor === undefined) Reflect.deleteProperty(document, 'fullscreenEnabled')
    else Object.defineProperty(document, 'fullscreenEnabled', fullscreenEnabledDescriptor)
    if (exitFullscreenDescriptor === undefined) Reflect.deleteProperty(document, 'exitFullscreen')
    else Object.defineProperty(document, 'exitFullscreen', exitFullscreenDescriptor)
    window.history.replaceState(null, '', '/')
    document.body.replaceChildren()
    window.localStorage.clear()
    vi.resetModules()
  })

  it('starts with a non-blocking warning when localStorage acquisition throws', async () => {
    document.body.innerHTML = '<main id="app"></main>'
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Storage is disabled', 'SecurityError')
      },
    })

    await expect(importEntry()).resolves.toBeDefined()

    const warning = document.querySelector<HTMLElement>('[data-warning]')
    expect(warning?.hidden).toBe(false)
    expect(warning?.textContent).not.toBe('')
  })

  it('disables fullscreen without aborting startup when capability detection throws', async () => {
    document.body.innerHTML = '<main id="app"></main>'
    Object.defineProperty(document, 'fullscreenEnabled', {
      configurable: true,
      get() {
        throw new DOMException('Fullscreen is blocked', 'SecurityError')
      },
    })

    await expect(importEntry()).resolves.toBeDefined()

    expect(document.querySelector('[data-action="fullscreen"]')).toBeNull()
  })

  it.each([
    ['requestFullscreen', false, true],
    ['exitFullscreen', true, false],
  ])('hides fullscreen when %s is missing despite enabled capability', async (_missingMethod, hasRequest, hasExit) => {
    document.body.innerHTML = '<main id="app"></main>'
    const root = document.querySelector<HTMLElement>('#app')
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true })
    if (hasRequest) Object.defineProperty(root, 'requestFullscreen', { configurable: true, value: vi.fn() })
    if (hasExit) Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: vi.fn() })

    await importEntry()

    expect(document.querySelector('[data-action="fullscreen"]')).toBeNull()
  })

  it.each([
    ['?embed=1', 'true', false],
    ['?embed=0', 'false', true],
    ['?embed=true', 'false', true],
  ])('uses exact embed semantics for %s', async (search, expected, hasBrandBar) => {
    window.history.replaceState(null, '', `/${search}`)
    document.body.innerHTML = '<main id="app"></main>'

    await importEntry()

    expect(document.querySelector('#app')?.getAttribute('data-embed')).toBe(expected)
    expect(document.querySelector('[data-brand-bar]') !== null).toBe(hasBrandBar)
  })

  it('checkpoints before destroying on pagehide', async () => {
    document.body.innerHTML = '<main id="app"></main>'
    await importEntry()

    expect(window.localStorage.getItem(APP_CONFIG.storageKey)).toBeNull()
    window.dispatchEvent(new Event('pagehide'))

    expect(window.localStorage.getItem(APP_CONFIG.storageKey)).not.toBeNull()
  })

  it('checkpoints without destroying on BFCache pagehide and destroys on a later non-persisted pagehide', async () => {
    document.body.innerHTML = '<main id="app"></main>'
    await importEntry()
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }))

    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))

    expect(window.localStorage.getItem(APP_CONFIG.storageKey)).not.toBeNull()
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }))
    expect(document.querySelector('.status')?.textContent).toBe('已暂停')

    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }))
    expect(document.querySelector('.status')?.textContent).toBe('已暂停')
  })
})
