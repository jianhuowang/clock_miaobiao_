import { describe, expect, it } from 'vitest'
import { createInitialState, transition } from './engine'
import { createLocalStorageRepository } from './storage'

const now = (monotonicMs: number, epochMs: number) => ({ monotonicMs, epochMs })

describe('local storage repository', () => {
  it('saves and restores an idle stopwatch', () => {
    const storage = new MapStorage()
    const repository = createLocalStorageRepository(storage, 'test')
    const state = createInitialState()

    expect(repository.save(state, now(0, 1_000))).toBeNull()
    expect(repository.load(now(500, 1_500))).toEqual({ state, warning: null })
  })

  it('saves and restores a paused stopwatch and its laps', () => {
    const storage = new MapStorage()
    const repository = createLocalStorageRepository(storage, 'test')
    let state = transition(createInitialState(), { type: 'start', now: now(0, 1_000) })
    state = transition(state, { type: 'lap', now: now(250, 1_250) })
    state = transition(state, { type: 'pause', now: now(500, 1_500) })
    expect(repository.save(state, now(500, 1_500))).toBeNull()
    expect(repository.load(now(2_000, 3_000))).toEqual({ state, warning: null })
  })

  it('adds closed-page wall time when restoring a running stopwatch', () => {
    const storage = new MapStorage()
    const repository = createLocalStorageRepository(storage, 'test')
    const running = transition(createInitialState(), { type: 'start', now: now(100, 1_000) })
    repository.save(running, now(600, 1_500))
    const result = repository.load(now(50, 3_500))
    expect(result.state).toMatchObject({ status: 'running', accumulatedMs: 2_500, startedAtMonotonicMs: 50, startedAtEpochMs: 3_500 })
  })

  it('saves and restores exactly 500 laps for a running stopwatch', () => {
    const storage = new MapStorage()
    const repository = createLocalStorageRepository(storage, 'test')
    const laps = Array.from({ length: 500 }, (_, offset) => ({
      index: 500 - offset,
      splitMs: 1_000,
      totalMs: (500 - offset) * 1_000,
    }))
    const state = {
      status: 'running' as const,
      accumulatedMs: 0,
      startedAtMonotonicMs: 0,
      startedAtEpochMs: 1_000,
      laps,
    }

    expect(repository.save(state, now(500_000, 501_000))).toBeNull()
    const result = repository.load(now(600_000, 601_000))

    expect(result.warning).toBeNull()
    expect(result.state.laps).toHaveLength(500)
    expect(result.state.laps[0]).toEqual(laps[0])
    expect(result.state.laps.at(-1)).toEqual(laps.at(-1))
  })

  it.each([
    ['malformed JSON', 'not-json'],
    ['unsupported version', JSON.stringify({ version: 2, status: 'idle', accumulatedMs: 0, startedAtEpochMs: null, laps: [] })],
    ['invalid status value', JSON.stringify({ version: 1, status: 'broken', accumulatedMs: 0, startedAtEpochMs: null, laps: [] })],
    ['missing version', JSON.stringify({ status: 'idle', accumulatedMs: 0, startedAtEpochMs: null, laps: [] })],
    ['missing status', JSON.stringify({ version: 1, accumulatedMs: 0, startedAtEpochMs: null, laps: [] })],
    ['missing accumulatedMs', JSON.stringify({ version: 1, status: 'idle', startedAtEpochMs: null, laps: [] })],
    ['missing startedAtEpochMs', JSON.stringify({ version: 1, status: 'idle', accumulatedMs: 0, laps: [] })],
    ['missing laps', JSON.stringify({ version: 1, status: 'idle', accumulatedMs: 0, startedAtEpochMs: null })],
    ['version has wrong type', JSON.stringify({ version: '1', status: 'idle', accumulatedMs: 0, startedAtEpochMs: null, laps: [] })],
    ['status has wrong type', JSON.stringify({ version: 1, status: 0, accumulatedMs: 0, startedAtEpochMs: null, laps: [] })],
    ['accumulatedMs has wrong type', JSON.stringify({ version: 1, status: 'idle', accumulatedMs: '0', startedAtEpochMs: null, laps: [] })],
    ['startedAtEpochMs has wrong type', JSON.stringify({ version: 1, status: 'running', accumulatedMs: 0, startedAtEpochMs: '1000', laps: [] })],
    ['laps has wrong type', JSON.stringify({ version: 1, status: 'idle', accumulatedMs: 0, startedAtEpochMs: null, laps: {} })],
    ['lap index has wrong type', JSON.stringify({ version: 1, status: 'paused', accumulatedMs: 1, startedAtEpochMs: null, laps: [{ index: '1', splitMs: 1, totalMs: 1 }] })],
    ['lap splitMs has wrong type', JSON.stringify({ version: 1, status: 'paused', accumulatedMs: 1, startedAtEpochMs: null, laps: [{ index: 1, splitMs: '1', totalMs: 1 }] })],
    ['lap totalMs has wrong type', JSON.stringify({ version: 1, status: 'paused', accumulatedMs: 1, startedAtEpochMs: null, laps: [{ index: 1, splitMs: 1, totalMs: '1' }] })],
  ])('discards invalid snapshot: %s', (_case, raw) => {
    const storage = new MapStorage([['test', raw]])
    const result = createLocalStorageRepository(storage, 'test').load(now(0, 1_000))
    expect(result.state).toEqual(createInitialState())
    expect(storage.getItem('test')).toBeNull()
  })

  it.each([
    ['idle snapshot has elapsed time', { version: 1, status: 'idle', accumulatedMs: 1, startedAtEpochMs: null, laps: [] }],
    ['idle snapshot has laps', { version: 1, status: 'idle', accumulatedMs: 0, startedAtEpochMs: null, laps: [{ index: 1, splitMs: 0, totalMs: 0 }] }],
    ['lap indices skip a value', { version: 1, status: 'paused', accumulatedMs: 3_000, startedAtEpochMs: null, laps: [{ index: 3, splitMs: 1_000, totalMs: 3_000 }, { index: 1, splitMs: 2_000, totalMs: 2_000 }] }],
    ['lap indices are not newest first', { version: 1, status: 'paused', accumulatedMs: 3_000, startedAtEpochMs: null, laps: [{ index: 1, splitMs: 1_000, totalMs: 3_000 }, { index: 2, splitMs: 2_000, totalMs: 2_000 }] }],
    ['lap totals increase toward older laps', { version: 1, status: 'paused', accumulatedMs: 3_000, startedAtEpochMs: null, laps: [{ index: 2, splitMs: 0, totalMs: 1_000 }, { index: 1, splitMs: 2_000, totalMs: 2_000 }] }],
    ['newest split does not equal adjacent total difference', { version: 1, status: 'paused', accumulatedMs: 3_000, startedAtEpochMs: null, laps: [{ index: 2, splitMs: 999, totalMs: 3_000 }, { index: 1, splitMs: 2_000, totalMs: 2_000 }] }],
    ['oldest split does not equal its total', { version: 1, status: 'paused', accumulatedMs: 3_000, startedAtEpochMs: null, laps: [{ index: 2, splitMs: 1_000, totalMs: 3_000 }, { index: 1, splitMs: 1_999, totalMs: 2_000 }] }],
    ['newest lap total exceeds accumulated time', { version: 1, status: 'paused', accumulatedMs: 2_999, startedAtEpochMs: null, laps: [{ index: 2, splitMs: 1_000, totalMs: 3_000 }, { index: 1, splitMs: 2_000, totalMs: 2_000 }] }],
  ])('discards semantically invalid snapshot: %s', (_case, snapshot) => {
    const storage = new MapStorage([['test', JSON.stringify(snapshot)]])

    const result = createLocalStorageRepository(storage, 'test').load(now(0, 1_000))

    expect(result.state).toEqual(createInitialState())
    expect(storage.getItem('test')).toBeNull()
  })

  it('returns a non-blocking warning when storage throws', () => {
    const storage = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') }, removeItem: () => undefined } as unknown as Storage
    const repository = createLocalStorageRepository(storage, 'test')
    expect(repository.load(now(0, 0)).warning).toBe('本次状态不会保存')
    expect(repository.save(createInitialState(), now(0, 0))).toBe('本次状态不会保存')
  })
})

class MapStorage implements Storage {
  private readonly values = new Map<string, string>()
  constructor(entries: [string, string][] = []) { entries.forEach(([key, value]) => this.values.set(key, value)) }
  get length() { return this.values.size }
  clear() { this.values.clear() }
  getItem(key: string) { return this.values.get(key) ?? null }
  key(index: number) { return [...this.values.keys()][index] ?? null }
  removeItem(key: string) { this.values.delete(key) }
  setItem(key: string, value: string) { this.values.set(key, value) }
}
