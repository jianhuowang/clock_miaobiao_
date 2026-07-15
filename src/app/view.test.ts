import { describe, expect, it, vi } from 'vitest'
import { createInitialState } from '../stopwatch/engine'
import { createStopwatchView } from './view'

describe('stopwatch view', () => {
  it('renders accessible idle controls and emits primary action', () => {
    const root = document.createElement('div')
    const view = createStopwatchView(root, { brandName: '专业秒表', logoUrl: null, embed: false })
    const handler = vi.fn()
    view.onAction(handler)
    view.render({ state: createInitialState(), elapsedMs: 0, warning: null, fullscreenAvailable: true })
    expect(root.querySelector('[data-time]')?.textContent).toBe('00:00.000')
    expect(root.querySelector<HTMLButtonElement>('[data-action="primary"]')?.textContent).toBe('开始')
    expect(root.querySelector<HTMLButtonElement>('[data-action="lap"]')?.disabled).toBe(true)
    root.querySelector<HTMLButtonElement>('[data-action="primary"]')?.click()
    expect(handler).toHaveBeenCalledWith('primary')
  })

  it('does not nest a main landmark when the root is main', () => {
    const root = document.createElement('main')

    createStopwatchView(root, { brandName: '专业秒表', logoUrl: null, embed: false })

    expect(root.querySelector('main')).toBeNull()
  })

  it('keeps the machine-readable duration in sync with elapsed time', () => {
    const root = document.createElement('div')
    const view = createStopwatchView(root, { brandName: '专业秒表', logoUrl: null, embed: false })

    view.render({ state: createInitialState(), elapsedMs: 61_009, warning: null, fullscreenAvailable: true })
    expect(root.querySelector<HTMLTimeElement>('[data-time]')?.dateTime).toBe('PT61.009S')

    view.render({ state: createInitialState(), elapsedMs: 0, warning: null, fullscreenAvailable: true })
    expect(root.querySelector<HTMLTimeElement>('[data-time]')?.dateTime).toBe('PT0S')
  })

  it('renders running controls and newest laps first', () => {
    const root = document.createElement('div')
    const view = createStopwatchView(root, { brandName: '专业秒表', logoUrl: null, embed: false })
    view.render({
      state: { status: 'running', accumulatedMs: 0, startedAtMonotonicMs: 0, startedAtEpochMs: 0, laps: [{ index: 2, splitMs: 750, totalMs: 2_000 }, { index: 1, splitMs: 1_250, totalMs: 1_250 }] },
      elapsedMs: 2_000,
      warning: null,
      fullscreenAvailable: false,
    })
    expect(root.querySelector('.status')?.textContent).toContain('运行中')
    expect(root.querySelector<HTMLButtonElement>('[data-action="primary"]')?.textContent).toBe('暂停')
    expect(root.querySelectorAll('[data-lap-row]')[0]?.textContent).toContain('#02')
    expect(root.querySelector('[data-action="fullscreen"]')).toBeNull()
  })

  it('renders exactly 500 lap rows for a running stopwatch', () => {
    const root = document.createElement('div')
    const view = createStopwatchView(root, { brandName: 'stopwatch', logoUrl: null, embed: false })
    const laps = Array.from({ length: 500 }, (_, offset) => ({
      index: 500 - offset,
      splitMs: 1_000,
      totalMs: (500 - offset) * 1_000,
    }))

    view.render({
      state: {
        status: 'running',
        accumulatedMs: 0,
        startedAtMonotonicMs: 0,
        startedAtEpochMs: 1_000,
        laps,
      },
      elapsedMs: 500_000,
      warning: null,
      fullscreenAvailable: true,
    })

    expect(root.querySelectorAll('[data-lap-row]')).toHaveLength(500)
  })

  it('updates only time DOM when a render keeps low-frequency state references unchanged', () => {
    const root = document.createElement('div')
    const view = createStopwatchView(root, { brandName: 'stopwatch', logoUrl: null, embed: false })
    const laps = [{ index: 1, splitMs: 1_000, totalMs: 1_000 }]
    const state = {
      status: 'running' as const,
      accumulatedMs: 0,
      startedAtMonotonicMs: 0,
      startedAtEpochMs: 1_000,
      laps,
    }
    view.render({ state, elapsedMs: 1_000, warning: null, fullscreenAvailable: true })
    const firstRow = root.querySelector('[data-lap-row]')
    const observed = [
      root.querySelector('.status'),
      root.querySelector('[data-warning]'),
      root.querySelector('[data-laps]'),
      root.querySelector('.controls'),
    ].map((target) => {
      if (target === null) throw new Error('Missing observed view element')
      const observer = new MutationObserver(() => undefined)
      observer.observe(target, { attributes: true, childList: true, characterData: true, subtree: true })
      return observer
    })

    view.render({ state, elapsedMs: 1_250, warning: null, fullscreenAvailable: true })

    expect(root.querySelector('[data-time]')?.textContent).toBe('00:01.250')
    expect(root.querySelector('[data-lap-row]')).toBe(firstRow)
    expect(observed.flatMap((observer) => observer.takeRecords())).toEqual([])
    observed.forEach((observer) => observer.disconnect())
  })

  it('rebuilds lap DOM when the laps array reference changes', () => {
    const root = document.createElement('div')
    const view = createStopwatchView(root, { brandName: 'stopwatch', logoUrl: null, embed: false })
    const state = {
      status: 'running' as const,
      accumulatedMs: 0,
      startedAtMonotonicMs: 0,
      startedAtEpochMs: 1_000,
      laps: [{ index: 1, splitMs: 1_000, totalMs: 1_000 }],
    }
    view.render({ state, elapsedMs: 1_000, warning: null, fullscreenAvailable: true })
    const firstRow = root.querySelector('[data-lap-row]')

    view.render({
      state: { ...state, laps: [...state.laps] },
      elapsedMs: 1_000,
      warning: null,
      fullscreenAvailable: true,
    })

    expect(root.querySelector('[data-lap-row]')).not.toBe(firstRow)
  })

  it.each([
    [false, '[data-brand-bar]'],
    [true, '.controls'],
  ])('places available fullscreen control in the approved container when embed is %s', (embed, containerSelector) => {
    const root = document.createElement('div')
    const view = createStopwatchView(root, { brandName: '专业秒表', logoUrl: null, embed })

    view.render({ state: createInitialState(), elapsedMs: 0, warning: null, fullscreenAvailable: true })

    expect(root.querySelector(`${containerSelector} > [data-action="fullscreen"]`)).not.toBeNull()
  })

  it.each(['idle', 'running', 'paused'] as const)('exposes %s status on the root while retaining status text', (status) => {
    const root = document.createElement('div')
    const view = createStopwatchView(root, { brandName: '专业秒表', logoUrl: null, embed: false })
    const state = { ...createInitialState(), status }

    view.render({ state, elapsedMs: 0, warning: null, fullscreenAvailable: true })

    expect(root.dataset.status).toBe(status)
    expect(root.querySelector('.status')?.textContent).not.toBe('')
  })

  it('marks embed mode and shows a compact latest-lap summary', () => {
    const root = document.createElement('div')
    createStopwatchView(root, { brandName: '专业秒表', logoUrl: null, embed: true })
    expect(root.dataset.embed).toBe('true')
    expect(root.querySelector('[data-brand-bar]')).toBeNull()
    expect(root.querySelector('[data-latest-lap]')).not.toBeNull()
  })

  it('shows a non-blocking storage warning', () => {
    const root = document.createElement('div')
    const view = createStopwatchView(root, { brandName: '专业秒表', logoUrl: null, embed: false })
    view.render({ state: createInitialState(), elapsedMs: 0, warning: '本次状态不会保存', fullscreenAvailable: true })
    expect(root.querySelector('[role="status"]')?.textContent).toContain('本次状态不会保存')
  })

  it('exposes stable hooks for full and compact lap layouts', () => {
    const root = document.createElement('div')
    createStopwatchView(root, { brandName: '专业秒表', logoUrl: null, embed: false })
    expect(root.querySelector('[data-lap-table]')).not.toBeNull()
    expect(root.querySelector('[data-latest-lap]')).not.toBeNull()
    expect(root.querySelector('[data-shortcuts]')).not.toBeNull()
  })

  it('applies the approved console classes and limits polite live regions', () => {
    const root = document.createElement('div')
    createStopwatchView(root, { brandName: '专业秒表', logoUrl: null, embed: false })

    expect(root.querySelector('.brand-bar .brand')).not.toBeNull()
    expect(root.querySelector('.console .status')).not.toBeNull()
    expect(root.querySelector('.console .time')).not.toBeNull()
    expect(root.querySelector('.controls .control--primary')).not.toBeNull()
    expect(root.querySelector('.laps [data-lap-table]')).not.toBeNull()
    expect(root.querySelector('.latest-lap')).not.toBeNull()
    expect(root.querySelector('.warning')).not.toBeNull()
    expect(root.querySelector('.shortcuts')).not.toBeNull()
    expect(root.querySelectorAll('[aria-live="polite"]')).toHaveLength(2)
    expect(root.querySelector('[data-time]')?.hasAttribute('aria-live')).toBe(false)
  })
})
