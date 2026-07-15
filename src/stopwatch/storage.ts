import { createInitialState, getElapsedMs } from './engine'
import type { ClockReading, Lap, StopwatchState, StopwatchStatus } from './types'

export interface SnapshotV1 {
  version: 1
  status: StopwatchStatus
  accumulatedMs: number
  startedAtEpochMs: number | null
  laps: Lap[]
}

export interface LoadResult {
  state: StopwatchState
  warning: string | null
}

export interface StopwatchRepository {
  load(now: ClockReading): LoadResult
  save(state: StopwatchState, now: ClockReading): string | null
}

const WARNING = '本次状态不会保存'

const isFiniteNonNegative = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0
const isLap = (value: unknown): value is Lap => {
  if (!value || typeof value !== 'object') return false
  const lap = value as Partial<Lap>
  return Number.isInteger(lap.index) && (lap.index ?? 0) > 0 && isFiniteNonNegative(lap.splitMs) && isFiniteNonNegative(lap.totalMs)
}

const hasValidSemantics = (snapshot: SnapshotV1): boolean => {
  if (snapshot.status === 'idle' && (snapshot.accumulatedMs !== 0 || snapshot.laps.length !== 0)) return false
  for (let offset = 0; offset < snapshot.laps.length; offset += 1) {
    const lap = snapshot.laps[offset]!
    const olderTotalMs = snapshot.laps[offset + 1]?.totalMs ?? 0
    if (lap.index !== snapshot.laps.length - offset) return false
    if (lap.totalMs < olderTotalMs) return false
    if (lap.splitMs !== lap.totalMs - olderTotalMs) return false
  }
  return (snapshot.laps[0]?.totalMs ?? 0) <= snapshot.accumulatedMs
}

const parseSnapshot = (raw: string): SnapshotV1 | null => {
  try {
    const value = JSON.parse(raw) as Partial<SnapshotV1>
    if (value.version !== 1 || !['idle', 'running', 'paused'].includes(value.status ?? '')) return null
    if (!isFiniteNonNegative(value.accumulatedMs) || !Array.isArray(value.laps) || !value.laps.every(isLap)) return null
    if (value.status === 'running' && !isFiniteNonNegative(value.startedAtEpochMs)) return null
    if (value.status !== 'running' && value.startedAtEpochMs !== null) return null
    const snapshot = value as SnapshotV1
    return hasValidSemantics(snapshot) ? snapshot : null
  } catch {
    return null
  }
}

export const createLocalStorageRepository = (storage: Storage, key: string): StopwatchRepository => ({
  load(now) {
    try {
      const raw = storage.getItem(key)
      if (raw === null) return { state: createInitialState(), warning: null }
      const snapshot = parseSnapshot(raw)
      if (snapshot === null) {
        storage.removeItem(key)
        return { state: createInitialState(), warning: null }
      }
      const closedMs = snapshot.status === 'running' ? Math.max(0, now.epochMs - (snapshot.startedAtEpochMs ?? now.epochMs)) : 0
      return {
        state: {
          status: snapshot.status,
          accumulatedMs: snapshot.accumulatedMs + closedMs,
          startedAtMonotonicMs: snapshot.status === 'running' ? now.monotonicMs : null,
          startedAtEpochMs: snapshot.status === 'running' ? now.epochMs : null,
          laps: snapshot.laps,
        },
        warning: null,
      }
    } catch {
      return { state: createInitialState(), warning: WARNING }
    }
  },
  save(state, now) {
    try {
      const snapshot: SnapshotV1 = {
        version: 1,
        status: state.status,
        accumulatedMs: getElapsedMs(state, now.monotonicMs),
        startedAtEpochMs: state.status === 'running' ? now.epochMs : null,
        laps: state.laps,
      }
      storage.setItem(key, JSON.stringify(snapshot))
      return null
    } catch {
      return WARNING
    }
  },
})
