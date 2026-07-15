import { describe, expect, it } from 'vitest'
import { createInitialState, transition } from './engine'
import { createLocalStorageRepository } from './storage'

const now = (monotonicMs: number, epochMs: number) => ({ monotonicMs, epochMs })

describe('local storage repository', () => {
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

  it.each(['not-json', '{"version":2}', '{"version":1,"status":"broken"}'])('discards invalid snapshot %s', (raw) => {
    const storage = new MapStorage([['test', raw]])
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
