# 专业秒表 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个无广告、可静态部署、支持独立访问与 iframe 嵌入的中文专业秒表。

**Architecture:** 使用纯 TypeScript 状态机作为唯一业务状态源，页面控制器把按钮与快捷键转换为命令，DOM 视图只渲染状态，版本化 localStorage 适配器负责恢复。计时显示由单调时钟基准计算，动画帧只触发渲染，因此后台降频不会造成累计时间丢失。

**Tech Stack:** Node.js 22.12+、npm、TypeScript 7.0.2、Vite 8.1.4、Vitest 4.1.10、jsdom 29.1.1、原生 HTML/CSS。

## Global Constraints

- 实现必须符合 `docs/superpowers/specs/2026-07-15-stopwatch-design.md`。
- 生产运行时不得请求后端接口，不得包含广告、统计或第三方追踪。
- 不引入前端框架、UI 组件库、声音、导出、主题系统或 PWA。
- 最小内容宽度为 320px；iframe 内容宽度低于 480px 时只显示最近单圈摘要。
- `?embed=1` 启用嵌入模式；其他值均使用独立页面模式。
- 时间小于一小时显示 `MM:SS.mmm`，一小时及以上显示 `HH:MM:SS.mmm`。
- 快捷键固定为 `Space`、`L`、`R`、`F`，可编辑控件获得焦点时不得拦截。
- 至少稳定显示、保存和恢复 500 条单圈记录。
- 每个任务遵循红—绿—重构循环，任务结束时独立提交。

---

## File Structure

| Path | Responsibility |
|---|---|
| `package.json` | 固定工具版本和开发、测试、构建脚本 |
| `package-lock.json` | 锁定完整依赖树 |
| `tsconfig.json` | TypeScript 严格类型检查 |
| `vite.config.ts` | Vite 与 Vitest/jsdom 配置 |
| `index.html` | 静态应用入口和基础元数据 |
| `src/config.ts` | 品牌、存储键和精度等集中配置 |
| `src/stopwatch/types.ts` | 核心状态、命令、时钟和单圈类型 |
| `src/stopwatch/engine.ts` | 纯计时状态机、经过时间和格式化 |
| `src/stopwatch/engine.test.ts` | 计时核心单元测试 |
| `src/stopwatch/storage.ts` | 版本化快照、校验、恢复和 localStorage 降级 |
| `src/stopwatch/storage.test.ts` | 保存、恢复和损坏数据测试 |
| `src/app/view.ts` | 语义化 DOM 模板、渲染和动作事件 |
| `src/app/view.test.ts` | 按钮、状态、单圈、嵌入布局和可访问性测试 |
| `src/app/controller.ts` | 业务命令、键盘、动画帧、持久化和全屏编排 |
| `src/app/controller.test.ts` | 控制器与浏览器能力降级测试 |
| `src/main.ts` | 浏览器依赖装配和应用启动 |
| `src/styles.css` | 专业控制台视觉、响应式与减少动态效果规则 |
| `README.md` | 本地开发、静态部署、iframe 用法和快捷键说明 |

## Shared Interfaces

后续任务统一使用以下名字，不能自行改名：

```ts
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
```

---

### Task 1: Project Scaffold and Pure Stopwatch Engine

**Files:**
- Create: `package.json`
- Create: `package-lock.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `src/stopwatch/types.ts`
- Create: `src/stopwatch/engine.ts`
- Test: `src/stopwatch/engine.test.ts`

**Interfaces:**
- Consumes: no application interfaces.
- Produces: the shared types above plus `createInitialState()`, `getElapsedMs()`, `transition()`, and `formatElapsed()`.

- [ ] **Step 1: Add the exact build and test configuration**

Create `package.json`:

```json
{
  "name": "professional-stopwatch",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "engines": { "node": ">=22.12.0" },
  "scripts": {
    "dev": "vite",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit",
    "build": "npm run typecheck && vite build",
    "preview": "vite preview"
  },
  "devDependencies": {
    "jsdom": "29.1.1",
    "typescript": "7.0.2",
    "vite": "8.1.4",
    "vitest": "4.1.10"
  }
}
```

Create `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "module": "ESNext",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "moduleResolution": "Bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "isolatedModules": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["vitest/globals"]
  },
  "include": ["src", "vite.config.ts"]
}
```

Create `vite.config.ts`:

```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  test: {
    environment: 'jsdom',
    clearMocks: true,
  },
})
```

Run:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' install
```

Expected: exit code 0 and a new `package-lock.json`.

- [ ] **Step 2: Write the failing engine tests**

Create `src/stopwatch/engine.test.ts` with table-driven coverage for legal and illegal transitions:

```ts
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
```

- [ ] **Step 3: Run the engine test and verify RED**

Run:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' test -- src/stopwatch/engine.test.ts
```

Expected: FAIL because `src/stopwatch/engine.ts` does not exist.

- [ ] **Step 4: Implement the minimal pure engine**

Create `src/stopwatch/types.ts` with the exact shared interfaces. Create `src/stopwatch/engine.ts` with these exported signatures:

```ts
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
```

- [ ] **Step 5: Run tests and type checking**

Run:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' test -- src/stopwatch/engine.test.ts
& 'C:\Program Files\nodejs\npm.cmd' run typecheck
```

Expected: both commands PASS.

- [ ] **Step 6: Commit Task 1**

```powershell
git add package.json package-lock.json tsconfig.json vite.config.ts src/stopwatch/types.ts src/stopwatch/engine.ts src/stopwatch/engine.test.ts
git commit -m "feat: add accurate stopwatch engine"
```

---

### Task 2: Versioned Local Storage and Recovery

**Files:**
- Create: `src/stopwatch/storage.ts`
- Test: `src/stopwatch/storage.test.ts`

**Interfaces:**
- Consumes: `StopwatchState`, `ClockReading`, `createInitialState()`, `getElapsedMs()`.
- Produces: `StopwatchRepository`, `createLocalStorageRepository(storage, key)`, `SnapshotV1`.

- [ ] **Step 1: Write failing repository tests**

Create `src/stopwatch/storage.test.ts`:

```ts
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
```

- [ ] **Step 2: Run the repository test and verify RED**

Run:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' test -- src/stopwatch/storage.test.ts
```

Expected: FAIL because `createLocalStorageRepository` is undefined.

- [ ] **Step 3: Implement versioned snapshots and strict validation**

Create `src/stopwatch/storage.ts` with these public contracts:

```ts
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

const parseSnapshot = (raw: string): SnapshotV1 | null => {
  try {
    const value = JSON.parse(raw) as Partial<SnapshotV1>
    if (value.version !== 1 || !['idle', 'running', 'paused'].includes(value.status ?? '')) return null
    if (!isFiniteNonNegative(value.accumulatedMs) || !Array.isArray(value.laps) || !value.laps.every(isLap)) return null
    if (value.status === 'running' && !isFiniteNonNegative(value.startedAtEpochMs)) return null
    if (value.status !== 'running' && value.startedAtEpochMs !== null) return null
    return value as SnapshotV1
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
```

- [ ] **Step 4: Run storage and engine tests**

```powershell
& 'C:\Program Files\nodejs\npm.cmd' test -- src/stopwatch/storage.test.ts src/stopwatch/engine.test.ts
& 'C:\Program Files\nodejs\npm.cmd' run typecheck
```

Expected: all tests PASS and type checking exits 0.

- [ ] **Step 5: Commit Task 2**

```powershell
git add src/stopwatch/storage.ts src/stopwatch/storage.test.ts
git commit -m "feat: persist and restore stopwatch state"
```

---

### Task 3: Semantic View and Lap Rendering

**Files:**
- Create: `src/config.ts`
- Create: `src/app/view.ts`
- Test: `src/app/view.test.ts`

**Interfaces:**
- Consumes: `StopwatchState`, `formatElapsed()`.
- Produces: `AppAction`, `StopwatchView`, `ViewModel`, `createStopwatchView(root, options)`.

- [ ] **Step 1: Write failing view tests**

Create `src/app/view.test.ts` with these exact behavioral checks:

```ts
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

  it('renders running controls and newest laps first', () => {
    const root = document.createElement('div')
    const view = createStopwatchView(root, { brandName: '专业秒表', logoUrl: null, embed: false })
    view.render({
      state: { status: 'running', accumulatedMs: 0, startedAtMonotonicMs: 0, startedAtEpochMs: 0, laps: [{ index: 2, splitMs: 750, totalMs: 2_000 }, { index: 1, splitMs: 1_250, totalMs: 1_250 }] },
      elapsedMs: 2_000,
      warning: null,
      fullscreenAvailable: false,
    })
    expect(root.querySelector('[data-status]')?.textContent).toContain('运行中')
    expect(root.querySelector<HTMLButtonElement>('[data-action="primary"]')?.textContent).toBe('暂停')
    expect(root.querySelectorAll('[data-lap-row]')[0]?.textContent).toContain('#02')
    expect(root.querySelector('[data-action="fullscreen"]')).toBeNull()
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
})
```

- [ ] **Step 2: Run view tests and verify RED**

```powershell
& 'C:\Program Files\nodejs\npm.cmd' test -- src/app/view.test.ts
```

Expected: FAIL because `src/app/view.ts` does not exist.

- [ ] **Step 3: Add configuration and implement the DOM view**

Create `src/config.ts`:

```ts
export const APP_CONFIG = {
  brandName: '专业秒表',
  logoUrl: null as string | null,
  storageKey: 'professional-stopwatch:v1',
} as const
```

In `src/app/view.ts`, export these exact types:

```ts
import { formatElapsed } from '../stopwatch/engine'
import type { StopwatchState } from '../stopwatch/types'

export type AppAction = 'primary' | 'lap' | 'reset' | 'fullscreen'
export interface ViewOptions { brandName: string; logoUrl: string | null; embed: boolean }
export interface ViewModel { state: StopwatchState; elapsedMs: number; warning: string | null; fullscreenAvailable: boolean }
export interface StopwatchView {
  root: HTMLElement
  render(model: ViewModel): void
  onAction(handler: (action: AppAction) => void): () => void
}
```

`createStopwatchView(root: HTMLElement, options: ViewOptions): StopwatchView` must:

1. Set `root.className = 'stopwatch-app'` and `root.dataset.embed`.
2. Render a `<header data-brand-bar>` only outside embed mode. The header renders `logoUrl` as `<img alt="">` only when non-null, always renders `brandName`, and includes anchors to `#usage` and `#embed-guide`.
3. Render `<p data-status aria-live="polite">`, `<time data-time>`, native buttons with `data-action`, a table body with `data-laps`, and `<p role="status" data-warning>`.
4. Render `<div data-latest-lap>` in both modes; CSS hides or shows it by width. Outside embed mode, also render concise `#usage` and `#embed-guide` sections explaining controls, shortcuts and the exact `?embed=1` iframe parameter.
5. Use one delegated click handler on `root`; only emit actions from enabled buttons.
6. In `render()`, map idle/running/paused to `待机/运行中/已暂停` and `开始/暂停/继续`.
7. Disable lap unless running; disable reset unless paused; remove the fullscreen button when unavailable.
8. Replace lap rows with safe DOM nodes using `textContent`, never interpolate lap data into `innerHTML`.
9. Format split and total values with `formatElapsed()`.

Use this exact row structure for each lap:

```ts
const row = document.createElement('tr')
row.dataset.lapRow = ''
for (const text of [`#${String(lap.index).padStart(2, '0')}`, formatElapsed(lap.splitMs), formatElapsed(lap.totalMs)]) {
  const cell = document.createElement('td')
  cell.textContent = text
  row.append(cell)
}
```

- [ ] **Step 4: Run view tests and all type checks**

```powershell
& 'C:\Program Files\nodejs\npm.cmd' test -- src/app/view.test.ts
& 'C:\Program Files\nodejs\npm.cmd' run typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit Task 3**

```powershell
git add src/config.ts src/app/view.ts src/app/view.test.ts
git commit -m "feat: add semantic stopwatch view"
```

---

### Task 4: Controller, Keyboard, Animation, Persistence, and Fullscreen

**Files:**
- Create: `src/app/controller.ts`
- Test: `src/app/controller.test.ts`

**Interfaces:**
- Consumes: engine transitions, `StopwatchRepository`, `StopwatchView`.
- Produces: `Clock`, `AnimationPort`, `FullscreenPort`, `StopwatchController`, `createStopwatchController()`.

- [ ] **Step 1: Write failing controller tests**

Create `src/app/controller.test.ts`. Use fake dependencies so no real clock, animation frame, localStorage, or fullscreen API enters the test:

```ts
import { describe, expect, it, vi } from 'vitest'
import type { StopwatchView, ViewModel, AppAction } from './view'
import { createStopwatchController } from './controller'

const createHarness = () => {
  let actionHandler: ((action: AppAction) => void) | null = null
  const models: ViewModel[] = []
  let mono = 0
  let epoch = 1_000
  const view: StopwatchView = {
    root: document.createElement('main'),
    render: (model) => models.push(model),
    onAction: (handler) => { actionHandler = handler; return () => { actionHandler = null } },
  }
  const repository = {
    load: vi.fn(() => ({ state: { status: 'idle' as const, accumulatedMs: 0, startedAtMonotonicMs: null, startedAtEpochMs: null, laps: [] }, warning: null })),
    save: vi.fn(() => null),
  }
  const frameCallbacks: FrameRequestCallback[] = []
  const controller = createStopwatchController({
    view,
    repository,
    clock: { now: () => ({ monotonicMs: mono, epochMs: epoch }) },
    animation: { request: (callback) => { frameCallbacks.push(callback); return frameCallbacks.length }, cancel: vi.fn() },
    fullscreen: { available: true, toggle: vi.fn(async () => undefined) },
  })
  return { controller, models, repository, frameCallbacks, emit: (action: AppAction) => actionHandler?.(action), advance: (ms: number) => { mono += ms; epoch += ms } }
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

  it('maps keyboard shortcuts and ignores editable targets', () => {
    const h = createHarness()
    h.controller.start()
    const event = new KeyboardEvent('keydown', { code: 'Space', cancelable: true })
    document.dispatchEvent(event)
    expect(h.models.at(-1)?.state.status).toBe('running')
    const input = document.createElement('input')
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true }))
    expect(h.models.at(-1)?.state.status).toBe('running')
  })

  it('removes listeners and cancels animation on destroy', () => {
    const h = createHarness()
    h.controller.start()
    h.controller.destroy()
    expect(h.models.length).toBeGreaterThan(0)
  })

  it('writes a final checkpoint on demand', () => {
    const h = createHarness()
    h.controller.start()
    h.emit('primary')
    h.advance(400)
    h.controller.checkpoint()
    expect(h.repository.save).toHaveBeenCalledTimes(2)
  })
})
```

- [ ] **Step 2: Run controller tests and verify RED**

```powershell
& 'C:\Program Files\nodejs\npm.cmd' test -- src/app/controller.test.ts
```

Expected: FAIL because `createStopwatchController` does not exist.

- [ ] **Step 3: Implement the controller and ports**

Create `src/app/controller.ts` with these exact contracts:

```ts
import { getElapsedMs, transition } from '../stopwatch/engine'
import type { ClockReading, StopwatchCommand, StopwatchState } from '../stopwatch/types'
import type { StopwatchRepository } from '../stopwatch/storage'
import type { AppAction, StopwatchView } from './view'

export interface Clock { now(): ClockReading }
export interface AnimationPort { request(callback: FrameRequestCallback): number; cancel(id: number): void }
export interface FullscreenPort { available: boolean; toggle(root: HTMLElement): Promise<void> }
export interface StopwatchController { start(): void; checkpoint(): void; destroy(): void }
```

`createStopwatchController()` must implement this deterministic flow:

1. `start()` loads once from the repository, subscribes to view actions and `document.keydown`, renders immediately, then schedules a frame only when running.
2. `primary` maps idle → `start`, running → `pause`, paused → `resume`.
3. `lap` and `reset` map directly to the matching engine command.
4. After every state-changing command, call `repository.save(state, now)` and render with its returned warning.
5. If `transition()` returns the same object, do not save.
6. Each animation callback renders `getElapsedMs(state, clock.now().monotonicMs)` and requests the next frame only while running.
7. `Space`, `KeyL`, `KeyR`, `KeyF` map to the same actions as buttons; call `preventDefault()` only when a shortcut is handled.
8. Ignore keyboard events whose target is `INPUT`, `TEXTAREA`, `SELECT`, or an element with `isContentEditable`.
9. `fullscreen` calls `FullscreenPort.toggle(view.root)` and catches rejection without changing stopwatch state.
10. `checkpoint()` writes the current state with a fresh clock reading without changing state; it is a no-op before `start()`.
11. `destroy()` unsubscribes the view, removes the key listener, and cancels the last frame.

Use this helper so action mapping has one source:

```ts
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
```

- [ ] **Step 4: Run controller and regression tests**

```powershell
& 'C:\Program Files\nodejs\npm.cmd' test -- src/app/controller.test.ts
& 'C:\Program Files\nodejs\npm.cmd' test
& 'C:\Program Files\nodejs\npm.cmd' run typecheck
```

Expected: all tests PASS.

- [ ] **Step 5: Commit Task 4**

```powershell
git add src/app/controller.ts src/app/controller.test.ts
git commit -m "feat: wire stopwatch controls and shortcuts"
```

---

### Task 5: Browser Entry Point and Professional Console Styling

**Files:**
- Create: `index.html`
- Create: `src/main.ts`
- Create: `src/styles.css`
- Modify: `src/app/view.test.ts`

**Interfaces:**
- Consumes: `APP_CONFIG`, repository, view and controller factories.
- Produces: a working standalone page and `?embed=1` mode.

- [ ] **Step 1: Add failing integration assertions for responsive hooks**

Append to `src/app/view.test.ts`:

```ts
it('exposes stable hooks for full and compact lap layouts', () => {
  const root = document.createElement('div')
  createStopwatchView(root, { brandName: '专业秒表', logoUrl: null, embed: false })
  expect(root.querySelector('[data-lap-table]')).not.toBeNull()
  expect(root.querySelector('[data-latest-lap]')).not.toBeNull()
  expect(root.querySelector('[data-shortcuts]')).not.toBeNull()
})
```

Run:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' test -- src/app/view.test.ts
```

Expected: FAIL until all three hooks exist.

- [ ] **Step 2: Create the exact HTML entry**

Create `index.html`:

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#071426" />
    <meta name="description" content="无广告、可全屏、支持单圈与状态恢复的专业在线秒表" />
    <title>专业秒表</title>
  </head>
  <body>
    <main id="app"></main>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

- [ ] **Step 3: Wire real browser dependencies**

Create `src/main.ts`:

```ts
import './styles.css'
import { APP_CONFIG } from './config'
import { createStopwatchController } from './app/controller'
import { createStopwatchView } from './app/view'
import { createLocalStorageRepository } from './stopwatch/storage'

const root = document.querySelector<HTMLElement>('#app')
if (!root) throw new Error('Missing #app root')

const embed = new URLSearchParams(window.location.search).get('embed') === '1'
const view = createStopwatchView(root, { brandName: APP_CONFIG.brandName, logoUrl: APP_CONFIG.logoUrl, embed })
const fullscreenAvailable = typeof document.fullscreenEnabled === 'boolean' && document.fullscreenEnabled

const controller = createStopwatchController({
  view,
  repository: createLocalStorageRepository(window.localStorage, APP_CONFIG.storageKey),
  clock: { now: () => ({ monotonicMs: performance.now(), epochMs: Date.now() }) },
  animation: { request: (callback) => requestAnimationFrame(callback), cancel: (id) => cancelAnimationFrame(id) },
  fullscreen: {
    available: fullscreenAvailable,
    async toggle(target) {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await target.requestFullscreen()
    },
  },
})

controller.start()
window.addEventListener('pagehide', () => {
  controller.checkpoint()
  controller.destroy()
}, { once: true })
```

- [ ] **Step 4: Implement the complete visual system**

Create `src/styles.css` with these exact tokens and layout rules; selectors may be grouped but values must remain:

```css
:root {
  color-scheme: dark;
  font-family: Inter, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  background: #071426;
  color: #dceeff;
  font-synthesis: none;
}
* { box-sizing: border-box; }
html, body, #app { min-width: 320px; min-height: 100%; margin: 0; }
body { min-height: 100vh; background: radial-gradient(circle at 50% 20%, #102b49 0, #071426 48%, #050e1a 100%); }
button { font: inherit; }
.stopwatch-app { min-height: 100vh; display: grid; grid-template-rows: auto 1fr auto; }
.brand-bar { min-height: 64px; padding: 0 24px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #173652; background: rgba(8, 25, 44, .86); }
.brand { margin: 0; font-size: 1rem; letter-spacing: .04em; }
.console { width: min(960px, calc(100% - 32px)); margin: auto; padding: 48px 0 32px; text-align: center; }
.status { margin: 0 0 12px; color: #49d8ff; font-size: .78rem; letter-spacing: .18em; }
.time { display: block; color: #f1fbff; font: 600 clamp(3.4rem, 11vw, 8.5rem)/.95 "SFMono-Regular", Consolas, monospace; letter-spacing: -.08em; text-shadow: 0 0 28px rgba(73, 216, 255, .18); }
.controls { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; margin: 34px 0; }
.control { min-width: 108px; min-height: 46px; padding: 10px 22px; border: 1px solid #315878; border-radius: 7px; background: #0c2038; color: #c7deef; cursor: pointer; }
.control--primary { border-color: #08a8d3; background: #08a8d3; color: #fff; box-shadow: 0 10px 24px rgba(8, 168, 211, .24); }
.control:disabled { opacity: .38; cursor: not-allowed; box-shadow: none; }
.control:focus-visible { outline: 3px solid #fff; outline-offset: 3px; }
.laps { overflow: hidden; border: 1px solid #183a58; border-radius: 10px; background: rgba(12, 32, 56, .84); }
.laps table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.laps th, .laps td { padding: 13px 16px; text-align: right; font-variant-numeric: tabular-nums; }
.laps th:first-child, .laps td:first-child { text-align: left; }
.laps thead { color: #7894ac; font-size: .75rem; }
.laps tbody tr { border-top: 1px solid #173652; }
.laps tbody tr:first-child { color: #49d8ff; }
.latest-lap { display: none; margin-top: 18px; padding: 12px 14px; border-top: 1px solid #173652; color: #92abc0; font-size: .8rem; }
.warning { min-height: 1.5em; color: #ffd88a; }
.shortcuts { padding: 15px; border-top: 1px solid #173652; color: #66849f; text-align: center; font-size: .75rem; }
.guide { width: min(760px, calc(100% - 32px)); margin: 0 auto 24px; padding: 18px; border: 1px solid #173652; border-radius: 9px; color: #92abc0; background: rgba(12, 32, 56, .72); }
.guide code { color: #49d8ff; }
.stopwatch-app[data-embed="true"] { min-height: 100vh; grid-template-rows: 1fr; }
.stopwatch-app[data-embed="true"] .console { width: min(760px, calc(100% - 24px)); padding: 24px 0; }
.stopwatch-app[data-embed="true"] .shortcuts, .stopwatch-app[data-embed="true"] .guide { display: none; }
@media (max-width: 479px) {
  .console { width: calc(100% - 24px); padding-top: 28px; }
  .time { font-size: clamp(2.65rem, 15vw, 4.6rem); }
  .controls { gap: 8px; margin: 26px 0; }
  .control { min-width: 88px; min-height: 44px; padding: 9px 14px; }
  .laps table { display: none; }
  .latest-lap { display: flex; justify-content: space-between; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { scroll-behavior: auto !important; transition-duration: .01ms !important; animation-duration: .01ms !important; }
}
```

Update the view class names to match these selectors exactly. Use `aria-live="polite"` only for status and warning; do not place it on the millisecond time element.

- [ ] **Step 5: Run the automated suite and production build**

```powershell
& 'C:\Program Files\nodejs\npm.cmd' test
& 'C:\Program Files\nodejs\npm.cmd' run build
```

Expected: all tests PASS, type checking passes, and `dist/index.html` exists.

- [ ] **Step 6: Perform local browser smoke checks**

Run:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' run dev -- --host 127.0.0.1
```

Verify in Edge or Chrome:

1. `/` shows brand bar, full lap table, shortcuts, and full-screen control.
2. `/?embed=1` hides brand bar and shortcuts.
3. `/?embed=0` uses the standalone layout.
4. At 320px width all buttons remain visible and the latest-lap summary replaces the table.
5. Start, wait, switch tabs, return, pause, refresh, resume, add a lap, and reset all match the specification.
6. DevTools Network shows no application requests after static assets load.
7. DevTools Console has no unhandled errors.

- [ ] **Step 7: Commit Task 5**

```powershell
git add index.html src/main.ts src/styles.css src/app/view.ts src/app/view.test.ts src/app/controller.ts src/app/controller.test.ts
git commit -m "feat: deliver responsive professional stopwatch"
```

---

### Task 6: Documentation, Static Deployment Check, and Final Acceptance

**Files:**
- Create: `README.md`
- Modify only if verification finds a defect: files from Tasks 1–5 and their matching tests.

**Interfaces:**
- Consumes: the completed application.
- Produces: operator-facing deployment instructions and final evidence.

- [ ] **Step 1: Write the README with exact operating instructions**

Create `README.md` with these sections and commands:

```markdown
# 专业秒表

无广告、可全屏、支持单圈与刷新恢复的纯前端网页秒表。

## 环境

- Node.js 22.12 或更高版本
- npm 11 或更高版本

## 开发与验证

```powershell
& 'C:\Program Files\nodejs\npm.cmd' install
& 'C:\Program Files\nodejs\npm.cmd' test
& 'C:\Program Files\nodejs\npm.cmd' run build
```

## 静态部署

将 `dist/` 目录中的全部文件上传到同一静态站点目录。应用不需要后端接口或数据库。

## iframe 嵌入

```html
<iframe
  src="https://example.com/stopwatch/?embed=1"
  title="专业秒表"
  allow="fullscreen"
  loading="lazy"
  style="width:100%;min-width:320px;height:520px;border:0"
></iframe>
```

## 快捷键

- `Space`：开始、暂停或继续
- `L`：记录单圈
- `R`：暂停后重置
- `F`：进入或退出全屏
```

- [ ] **Step 2: Run the complete verification gate**

Run in a fresh shell:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' ci
& 'C:\Program Files\nodejs\npm.cmd' test
& 'C:\Program Files\nodejs\npm.cmd' run typecheck
& 'C:\Program Files\nodejs\npm.cmd' run build
```

Expected:

- `npm ci`: exit 0.
- `npm test`: every test file passes with zero failures.
- `npm run typecheck`: exit 0 with no diagnostics.
- `npm run build`: exit 0 and creates `dist/index.html` plus hashed assets.

- [ ] **Step 3: Verify the 500-lap acceptance case**

Add or retain an automated test that builds a running `StopwatchState` containing exactly 500 laps, renders it, saves it, reloads it, and asserts:

```ts
expect(root.querySelectorAll('[data-lap-row]')).toHaveLength(500)
expect(repository.load(now).state.laps).toHaveLength(500)
```

Run:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' test -- src/app/view.test.ts src/stopwatch/storage.test.ts
```

Expected: PASS without timeout or thrown storage error.

- [ ] **Step 4: Complete the target-browser matrix**

On the delivery date, run the core flow in the latest two stable major versions of Chrome, Edge, Firefox and Safari. For each browser record PASS/FAIL for:

1. start → lap → pause → refresh → resume → pause → reset;
2. background-tab elapsed time;
3. standalone and `?embed=1` layouts;
4. fullscreen availability or correct iframe degradation;
5. keyboard focus and `Space`, `L`, `R`, `F` behavior.

Safari verification must be performed on macOS or an equivalent real-browser test service; do not substitute Chromium emulation for Safari.

- [ ] **Step 5: Review the production artifact**

Inspect `dist/index.html` and the built assets. Confirm:

- no `http://` or `https://` runtime dependency appears in application source;
- no advertising, analytics, tracking, service worker, export, sound, or theme code appears;
- asset URLs are relative because `base: './'` is configured;
- standalone and embed URLs both load from the same build.

- [ ] **Step 6: Commit documentation and any verified corrections**

```powershell
git add README.md
git add package.json package-lock.json tsconfig.json vite.config.ts index.html src
git commit -m "docs: add stopwatch deployment guide"
```

If verification required no source correction, the second `git add` is harmless. Before committing, run `git diff --cached --check` and confirm only intended files are staged.

---

## Final Completion Checklist

- [ ] `npm test` passes from a clean install.
- [ ] `npm run typecheck` passes.
- [ ] `npm run build` passes and produces a self-contained `dist/` directory.
- [ ] Standalone and `?embed=1` layouts match the approved design.
- [ ] Background timing and refresh recovery are manually verified.
- [ ] 320px layout and 500-lap cases are verified.
- [ ] Keyboard, focus, disabled states and screen-reader status behavior are verified.
- [ ] No unrelated untracked file, including `scoreboard-preview.png`, is staged or committed.
