import { afterEach, describe, expect, it, vi } from 'vitest'
import type { StopwatchRepository } from '../stopwatch/storage'
import type { AppAction, StopwatchView, ViewModel } from './view'
import { createStopwatchController } from './controller'

const controllers: Array<ReturnType<typeof createStopwatchController>> = []

afterEach(() => {
  for (const controller of controllers.splice(0)) controller.destroy()
  document.body.replaceChildren()
})

const createHarness = () => {
  let actionHandler: ((action: AppAction) => void) | null = null
  const models: ViewModel[] = []
  let mono = 0
  let epoch = 1_000
  const unsubscribe = vi.fn(() => { actionHandler = null })
  const view: StopwatchView = {
    root: document.createElement('main'),
    render: (model) => models.push(model),
    onAction: (handler) => {
      actionHandler = handler
      return unsubscribe
    },
  }
  const repository: StopwatchRepository & {
    load: ReturnType<typeof vi.fn<StopwatchRepository['load']>>
    save: ReturnType<typeof vi.fn<StopwatchRepository['save']>>
  } = {
    load: vi.fn(() => ({
      state: {
        status: 'idle' as const,
        accumulatedMs: 0,
        startedAtMonotonicMs: null,
        startedAtEpochMs: null,
        laps: [],
      },
      warning: null,
    })),
    save: vi.fn(() => null),
  }
  const frameCallbacks: FrameRequestCallback[] = []
  const cancel = vi.fn<(id: number) => void>()
  const toggle = vi.fn(async () => undefined)
  const controller = createStopwatchController({
    view,
    repository,
    clock: { now: () => ({ monotonicMs: mono, epochMs: epoch }) },
    animation: {
      request: (callback) => {
        frameCallbacks.push(callback)
        return frameCallbacks.length
      },
      cancel,
    },
    fullscreen: { available: true, toggle },
  })
  controllers.push(controller)

  return {
    controller,
    models,
    repository,
    frameCallbacks,
    cancel,
    toggle,
    unsubscribe,
    emit: (action: AppAction) => actionHandler?.(action),
    advance: (ms: number) => { mono += ms; epoch += ms },
  }
}

describe('stopwatch controller', () => {
  it('maps the primary action through start, pause, and resume and saves each change', () => {
    const h = createHarness()
    h.controller.start()
    h.emit('primary')
    h.advance(500)
    h.emit('primary')
    h.emit('primary')

    expect(h.repository.save).toHaveBeenCalledTimes(3)
    expect(h.models.at(-1)?.state.status).toBe('running')
  })

  it('renders elapsed time from the clock on an animation frame', () => {
    const h = createHarness()
    h.controller.start()
    h.emit('primary')
    h.advance(750)
    h.frameCallbacks.at(-1)?.(0)

    expect(h.models.at(-1)?.elapsedMs).toBe(750)
  })

  it('maps keyboard shortcuts and ignores attached editable targets', () => {
    const h = createHarness()
    h.controller.start()
    const event = new KeyboardEvent('keydown', { code: 'Space', cancelable: true })
    document.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(h.models.at(-1)?.state.status).toBe('running')

    const input = document.createElement('input')
    const textarea = document.createElement('textarea')
    const select = document.createElement('select')
    const contenteditable = document.createElement('div')
    contenteditable.setAttribute('contenteditable', 'true')
    const editableTargets = [
      ['INPUT', input],
      ['TEXTAREA', textarea],
      ['SELECT', select],
      ['contenteditable', contenteditable],
    ] as const
    document.body.append(...editableTargets.map(([, target]) => target))

    for (const [kind, target] of editableTargets) {
      const editableEvent = new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true })
      target.dispatchEvent(editableEvent)
      expect(editableEvent.defaultPrevented, kind).toBe(false)
    }
    expect(h.models.at(-1)?.state.status).toBe('running')
  })

  it.each([
    ['Control', { ctrlKey: true }],
    ['Meta', { metaKey: true }],
    ['Alt', { altKey: true }],
    ['Shift', { shiftKey: true }],
    ['repeat', { repeat: true }],
  ])('ignores %s keyboard shortcuts', (_kind, modifier) => {
    const h = createHarness()
    h.controller.start()
    const event = new KeyboardEvent('keydown', { code: 'Space', cancelable: true, ...modifier })

    document.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(false)
    expect(h.models.at(-1)?.state.status).toBe('idle')
    expect(h.repository.save).not.toHaveBeenCalled()
  })

  it.each([
    ['Ctrl+R', { ctrlKey: true }],
    ['Meta+R', { metaKey: true }],
  ])('does not reset or persist empty state for %s while paused', (_shortcut, modifier) => {
    const h = createHarness()
    h.controller.start()
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }))
    h.advance(250)
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }))
    const event = new KeyboardEvent('keydown', { code: 'KeyR', cancelable: true, ...modifier })

    document.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(false)
    expect(h.models.at(-1)?.state).toMatchObject({ status: 'paused', accumulatedMs: 250 })
    expect(h.repository.save).toHaveBeenCalledTimes(2)
  })

  it.each(['KeyL', 'KeyR'])('leaves invalid %s shortcuts unhandled', (code) => {
    const h = createHarness()
    h.controller.start()
    const event = new KeyboardEvent('keydown', { code, cancelable: true })

    document.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(false)
    expect(h.models.at(-1)?.state.status).toBe('idle')
    expect(h.repository.save).not.toHaveBeenCalled()
  })

  it('ignores shortcuts dispatched from descendants of contenteditable regions', () => {
    const h = createHarness()
    h.controller.start()
    const contenteditable = document.createElement('div')
    contenteditable.setAttribute('contenteditable', 'true')
    const child = document.createElement('span')
    contenteditable.append(child)
    document.body.append(contenteditable)

    const event = new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true })
    child.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(false)
    expect(h.models.at(-1)?.state.status).toBe('idle')
    expect(h.repository.save).not.toHaveBeenCalled()
  })

  it('maps lap, reset, and fullscreen shortcuts to their actions', () => {
    const h = createHarness()
    h.controller.start()
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }))
    h.advance(250)
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyL', cancelable: true }))
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }))
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', cancelable: true }))
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', cancelable: true }))

    expect(h.repository.save).toHaveBeenCalledTimes(4)
    expect(h.models.at(-1)?.state.status).toBe('idle')
    expect(h.toggle).toHaveBeenCalledWith(expect.any(HTMLElement))
  })

  it('does not persist commands that leave state unchanged', () => {
    const h = createHarness()
    h.controller.start()
    h.emit('lap')
    h.emit('reset')

    expect(h.repository.save).not.toHaveBeenCalled()
  })

  it('does not duplicate listeners or animation frames when started twice', () => {
    const h = createHarness()
    h.controller.start()
    h.controller.start()
    h.emit('primary')

    expect(h.repository.load).toHaveBeenCalledTimes(1)
    expect(h.repository.save).toHaveBeenCalledTimes(1)
    expect(h.frameCallbacks).toHaveLength(1)
  })

  it('removes listeners and cancels animation on destroy', () => {
    const h = createHarness()
    h.controller.start()
    h.emit('primary')
    h.controller.destroy()
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }))
    h.emit('primary')

    expect(h.unsubscribe).toHaveBeenCalledTimes(1)
    expect(h.cancel).toHaveBeenCalledTimes(1)
    expect(h.repository.save).toHaveBeenCalledTimes(1)
  })

  it('writes a final checkpoint on demand and is a no-op before start', () => {
    const h = createHarness()
    h.controller.checkpoint()
    expect(h.repository.save).not.toHaveBeenCalled()

    h.controller.start()
    h.emit('primary')
    h.advance(400)
    h.controller.checkpoint()
    expect(h.repository.save).toHaveBeenCalledTimes(2)
    expect(h.repository.save).toHaveBeenLastCalledWith(h.models.at(-1)?.state, {
      monotonicMs: 400,
      epochMs: 1_400,
    })
  })

  it('renders repository warnings and survives fullscreen rejection', async () => {
    const h = createHarness()
    h.repository.save.mockReturnValueOnce('storage unavailable')
    h.toggle.mockRejectedValueOnce(new Error('denied'))
    h.controller.start()
    h.emit('primary')
    h.emit('fullscreen')
    await Promise.resolve()

    expect(h.models.at(-1)?.warning).toBe('storage unavailable')
    expect(h.models.at(-1)?.state.status).toBe('running')
  })
})
