import { getElapsedMs, transition } from '../stopwatch/engine'
import type { StopwatchRepository } from '../stopwatch/storage'
import type { ClockReading, StopwatchCommand, StopwatchState } from '../stopwatch/types'
import type { AppAction, StopwatchView } from './view'

export interface Clock { now(): ClockReading }
export interface AnimationPort { request(callback: FrameRequestCallback): number; cancel(id: number): void }
export interface FullscreenPort { available: boolean; toggle(root: HTMLElement): Promise<void> }
export interface StopwatchController { start(): void; checkpoint(): void; destroy(): void }

interface ControllerOptions {
  view: StopwatchView
  repository: StopwatchRepository
  clock: Clock
  animation: AnimationPort
  fullscreen: FullscreenPort
}

const commandFor = (action: AppAction, state: StopwatchState, now: ClockReading): StopwatchCommand | null => {
  if (action === 'primary') {
    if (state.status === 'idle') return { type: 'start', now }
    if (state.status === 'running') return { type: 'pause', now }
    return { type: 'resume', now }
  }
  if (action === 'lap') return { type: 'lap', now }
  if (action === 'reset') return { type: 'reset', now }
  return null
}

const actionForKey = (code: string): AppAction | null => {
  if (code === 'Space') return 'primary'
  if (code === 'KeyL') return 'lap'
  if (code === 'KeyR') return 'reset'
  if (code === 'KeyF') return 'fullscreen'
  return null
}

const isEditableTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
    || target.isContentEditable
    || target.closest('[contenteditable]:not([contenteditable="false"])') !== null
}

export const createStopwatchController = ({
  view,
  repository,
  clock,
  animation,
  fullscreen,
}: ControllerOptions): StopwatchController => {
  let state: StopwatchState | null = null
  let warning: string | null = null
  let frameId: number | null = null
  let unsubscribe: (() => void) | null = null
  let started = false
  let destroyed = false

  const render = (now: ClockReading) => {
    if (state === null) return
    view.render({
      state,
      elapsedMs: getElapsedMs(state, now.monotonicMs),
      warning,
      fullscreenAvailable: fullscreen.available,
    })
  }

  const cancelFrame = () => {
    if (frameId === null) return
    animation.cancel(frameId)
    frameId = null
  }

  const scheduleFrame = () => {
    if (state?.status !== 'running' || frameId !== null || destroyed) return
    frameId = animation.request(() => {
      frameId = null
      if (state?.status !== 'running' || destroyed) return
      render(clock.now())
      scheduleFrame()
    })
  }

  const handleAction = (action: AppAction): boolean => {
    if (state === null || destroyed) return false
    if (action === 'fullscreen') {
      if (!fullscreen.available) return false
      void fullscreen.toggle(view.root).catch(() => undefined)
      return true
    }

    const now = clock.now()
    const command = commandFor(action, state, now)
    if (command === null) return false
    const nextState = transition(state, command)
    if (nextState === state) return false

    state = nextState
    warning = repository.save(state, now)
    render(now)
    if (state.status === 'running') scheduleFrame()
    else cancelFrame()
    return true
  }

  const onKeydown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.repeat) return
    if (isEditableTarget(event.target)) return
    const action = actionForKey(event.code)
    if (action !== null && handleAction(action)) event.preventDefault()
  }

  return {
    start() {
      if (started || destroyed) return
      started = true
      const now = clock.now()
      const loaded = repository.load(now)
      state = loaded.state
      warning = loaded.warning
      unsubscribe = view.onAction((action) => { handleAction(action) })
      document.addEventListener('keydown', onKeydown)
      render(now)
      scheduleFrame()
    },
    checkpoint() {
      if (state === null || destroyed) return
      const now = clock.now()
      warning = repository.save(state, now)
    },
    destroy() {
      if (!started || destroyed) return
      destroyed = true
      unsubscribe?.()
      unsubscribe = null
      document.removeEventListener('keydown', onKeydown)
      cancelFrame()
    },
  }
}
