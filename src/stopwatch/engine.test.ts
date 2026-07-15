import { describe, expect, it } from 'vitest'
import { createInitialState, formatElapsed, getElapsedMs, transition } from './engine'

const at = (monotonicMs: number, epochMs = monotonicMs + 1_700_000_000_000) => ({ monotonicMs, epochMs })

describe('stopwatch engine', () => {
  it('starts, derives elapsed time from the clock, pauses, and resumes', () => {
    const started = transition(createInitialState(), { type: 'start', now: at(100) })
    expect(started.status).toBe('running')
    expect(getElapsedMs(started, 350)).toBe(250)

    const paused = transition(started, { type: 'pause', now: at(600) })
    expect(paused).toMatchObject({ status: 'paused', accumulatedMs: 500 })
    expect(getElapsedMs(paused, 5_000)).toBe(500)

    const resumed = transition(paused, { type: 'resume', now: at(900) })
    expect(getElapsedMs(resumed, 1_100)).toBe(700)
  })

  it('records newest lap first with split and total time', () => {
    let state = transition(createInitialState(), { type: 'start', now: at(0) })
    state = transition(state, { type: 'lap', now: at(1_250) })
    state = transition(state, { type: 'lap', now: at(2_000) })
    expect(state.laps).toEqual([
      { index: 2, splitMs: 750, totalMs: 2_000 },
      { index: 1, splitMs: 1_250, totalMs: 1_250 },
    ])
  })

  it('ignores commands that are invalid for the current state', () => {
    const idle = createInitialState()
    expect(transition(idle, { type: 'lap', now: at(100) })).toBe(idle)
    expect(transition(idle, { type: 'reset', now: at(100) })).toBe(idle)
  })

  it('resets only a paused stopwatch', () => {
    const running = transition(createInitialState(), { type: 'start', now: at(0) })
    expect(transition(running, { type: 'reset', now: at(500) })).toBe(running)
    const paused = transition(running, { type: 'pause', now: at(500) })
    expect(transition(paused, { type: 'reset', now: at(500) })).toEqual(createInitialState())
  })

  it.each([
    [0, '00:00.000'],
    [61_009, '01:01.009'],
    [3_600_000, '01:00:00.000'],
    [360_000_001, '100:00:00.001'],
  ])('formats %i milliseconds as %s', (milliseconds, expected) => {
    expect(formatElapsed(milliseconds)).toBe(expected)
  })
})
