import type { StopwatchCommand, StopwatchState } from './types'

export const createInitialState = (): StopwatchState => ({
  status: 'idle',
  accumulatedMs: 0,
  startedAtMonotonicMs: null,
  startedAtEpochMs: null,
  laps: [],
})

export const getElapsedMs = (state: StopwatchState, nowMonotonicMs: number): number => {
  if (state.status !== 'running' || state.startedAtMonotonicMs === null) return state.accumulatedMs
  return state.accumulatedMs + Math.max(0, nowMonotonicMs - state.startedAtMonotonicMs)
}

export const transition = (state: StopwatchState, command: StopwatchCommand): StopwatchState => {
  if (command.type === 'start' && state.status === 'idle') {
    return { ...state, status: 'running', startedAtMonotonicMs: command.now.monotonicMs, startedAtEpochMs: command.now.epochMs }
  }
  if (command.type === 'pause' && state.status === 'running') {
    return { ...state, status: 'paused', accumulatedMs: getElapsedMs(state, command.now.monotonicMs), startedAtMonotonicMs: null, startedAtEpochMs: null }
  }
  if (command.type === 'resume' && state.status === 'paused') {
    return { ...state, status: 'running', startedAtMonotonicMs: command.now.monotonicMs, startedAtEpochMs: command.now.epochMs }
  }
  if (command.type === 'lap' && state.status === 'running') {
    const totalMs = getElapsedMs(state, command.now.monotonicMs)
    const previousTotalMs = state.laps[0]?.totalMs ?? 0
    return { ...state, laps: [{ index: state.laps.length + 1, splitMs: totalMs - previousTotalMs, totalMs }, ...state.laps] }
  }
  if (command.type === 'reset' && state.status === 'paused') return createInitialState()
  return state
}

const pad = (value: number, width: number) => String(value).padStart(width, '0')

export const formatElapsed = (milliseconds: number): string => {
  const total = Math.max(0, Math.floor(milliseconds))
  const hours = Math.floor(total / 3_600_000)
  const minutes = Math.floor(total / 60_000) % 60
  const seconds = Math.floor(total / 1_000) % 60
  const ms = total % 1_000
  return hours > 0
    ? `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(seconds, 2)}.${pad(ms, 3)}`
    : `${pad(minutes, 2)}:${pad(seconds, 2)}.${pad(ms, 3)}`
}
