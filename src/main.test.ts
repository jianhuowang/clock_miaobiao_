import { afterEach, describe, expect, it, vi } from 'vitest'
import { APP_CONFIG } from './config'

const localStorageDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage')
const fullscreenEnabledDescriptor = Object.getOwnPropertyDescriptor(document, 'fullscreenEnabled')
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
})
