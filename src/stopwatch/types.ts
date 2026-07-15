export type StopwatchStatus = 'idle' | 'running' | 'paused'

export interface ClockReading {
  monotonicMs: number
  epochMs: number
}

export interface Lap {
  index: number
  splitMs: number
  totalMs: number
}

export interface StopwatchState {
  status: StopwatchStatus
  accumulatedMs: number
  startedAtMonotonicMs: number | null
  startedAtEpochMs: number | null
  laps: Lap[]
}

export type StopwatchCommand =
  | { type: 'start'; now: ClockReading }
  | { type: 'pause'; now: ClockReading }
  | { type: 'resume'; now: ClockReading }
  | { type: 'lap'; now: ClockReading }
  | { type: 'reset'; now: ClockReading }
