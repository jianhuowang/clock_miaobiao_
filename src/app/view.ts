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

export const createStopwatchView = (root: HTMLElement, options: ViewOptions): StopwatchView => {
  root.className = 'stopwatch-app'
  root.dataset.embed = String(options.embed)
  root.dataset.status = 'idle'
  root.replaceChildren()

  let brandBar: HTMLElement | null = null
  if (!options.embed) {
    const header = document.createElement('header')
    header.className = 'brand-bar'
    header.dataset.brandBar = ''
    brandBar = header
    if (options.logoUrl !== null) {
      const logo = document.createElement('img')
      logo.src = options.logoUrl
      logo.alt = ''
      header.append(logo)
    }
    const brand = document.createElement('span')
    brand.className = 'brand'
    brand.textContent = options.brandName
    header.append(brand)

    const navigation = document.createElement('nav')
    const usageLink = document.createElement('a')
    usageLink.href = '#usage'
    usageLink.textContent = '使用说明'
    const embedLink = document.createElement('a')
    embedLink.href = '#embed-guide'
    embedLink.textContent = '嵌入指南'
    navigation.append(usageLink, embedLink)
    header.append(navigation)
    root.append(header)
  }

  const content = document.createElement('div')
  content.className = 'console'
  const timerSection = document.createElement('section')
  const status = document.createElement('p')
  status.className = 'status'
  status.dataset.status = ''
  status.setAttribute('aria-live', 'polite')
  status.textContent = '待机'
  const time = document.createElement('time')
  time.className = 'time'
  time.dataset.time = ''
  time.textContent = formatElapsed(0)
  time.dateTime = 'PT0S'
  timerSection.append(status, time)

  const controls = document.createElement('div')
  controls.className = 'controls'
  const primaryButton = document.createElement('button')
  primaryButton.className = 'control control--primary'
  primaryButton.type = 'button'
  primaryButton.dataset.action = 'primary'
  primaryButton.textContent = '开始'
  const lapButton = document.createElement('button')
  lapButton.className = 'control'
  lapButton.type = 'button'
  lapButton.dataset.action = 'lap'
  lapButton.textContent = '计次'
  lapButton.disabled = true
  const resetButton = document.createElement('button')
  resetButton.className = 'control'
  resetButton.type = 'button'
  resetButton.dataset.action = 'reset'
  resetButton.textContent = '重置'
  resetButton.disabled = true
  let fullscreenButton: HTMLButtonElement | null = document.createElement('button')
  fullscreenButton.className = 'control'
  fullscreenButton.type = 'button'
  fullscreenButton.dataset.action = 'fullscreen'
  fullscreenButton.textContent = '全屏'
  controls.append(primaryButton, lapButton, resetButton)
  const fullscreenContainer: HTMLElement = options.embed ? controls : brandBar!
  fullscreenContainer.append(fullscreenButton)
  timerSection.append(controls)

  content.append(timerSection)

  const lapsPanel = document.createElement('div')
  lapsPanel.className = 'laps'
  const lapsTable = document.createElement('table')
  lapsTable.dataset.lapTable = ''
  const caption = document.createElement('caption')
  caption.textContent = '计次记录'
  const heading = document.createElement('tr')
  for (const text of ['计次', '分段', '总计']) {
    const cell = document.createElement('th')
    cell.scope = 'col'
    cell.textContent = text
    heading.append(cell)
  }
  const tableHead = document.createElement('thead')
  tableHead.append(heading)
  const laps = document.createElement('tbody')
  laps.dataset.laps = ''
  lapsTable.append(caption, tableHead, laps)
  const latestLap = document.createElement('div')
  latestLap.className = 'latest-lap'
  latestLap.dataset.latestLap = ''
  latestLap.textContent = '暂无计次'
  lapsPanel.append(lapsTable, latestLap)
  content.append(lapsPanel)

  const warning = document.createElement('p')
  warning.className = 'warning'
  warning.dataset.warning = ''
  warning.setAttribute('role', 'status')
  warning.setAttribute('aria-live', 'polite')
  warning.hidden = true
  content.append(warning)
  root.append(content)

  if (!options.embed) {
    const footer = document.createElement('footer')
    const usage = document.createElement('section')
    usage.className = 'guide'
    usage.id = 'usage'
    const usageHeading = document.createElement('h2')
    usageHeading.textContent = '使用说明'
    const usageText = document.createElement('p')
    usageText.textContent = '使用开始、暂停、继续、计次和重置按钮操作秒表。键盘快捷键：空格开始或暂停，L 计次，R 重置，F 全屏。'
    usage.append(usageHeading, usageText)

    const embedGuide = document.createElement('section')
    embedGuide.className = 'guide'
    embedGuide.id = 'embed-guide'
    const embedHeading = document.createElement('h2')
    embedHeading.textContent = '嵌入指南'
    const embedText = document.createElement('p')
    embedText.textContent = '在 iframe 地址后添加 ?embed=1 参数即可启用紧凑嵌入模式。'
    embedGuide.append(embedHeading, embedText)
    const shortcuts = document.createElement('div')
    shortcuts.className = 'shortcuts'
    shortcuts.dataset.shortcuts = ''
    shortcuts.textContent = '快捷键：空格 开始/暂停 · L 计次 · R 重置 · F 全屏'
    footer.append(usage, embedGuide, shortcuts)
    root.append(footer)
  }

  const handlers = new Set<(action: AppAction) => void>()
  root.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return
    const button = event.target.closest<HTMLButtonElement>('button[data-action]')
    if (button === null || button.disabled || !root.contains(button)) return
    const action = button.dataset.action as AppAction
    for (const handler of handlers) handler(action)
  })

  const labels = {
    idle: { status: '待机', primary: '开始' },
    running: { status: '运行中', primary: '暂停' },
    paused: { status: '已暂停', primary: '继续' },
  } as const
  let renderedStatus: StopwatchState['status'] | null = null
  let renderedWarning: string | null | undefined
  let renderedFullscreenAvailable: boolean | null = null
  let renderedLaps: StopwatchState['laps'] | null = null

  return {
    root,
    render(model) {
      if (model.state.status !== renderedStatus) {
        renderedStatus = model.state.status
        root.dataset.status = model.state.status
        status.textContent = labels[model.state.status].status
        primaryButton.textContent = labels[model.state.status].primary
        lapButton.disabled = model.state.status !== 'running'
        resetButton.disabled = model.state.status !== 'paused'
      }
      time.textContent = formatElapsed(model.elapsedMs)
      const elapsedMilliseconds = Math.max(0, Math.floor(model.elapsedMs))
      time.dateTime = elapsedMilliseconds === 0 ? 'PT0S' : `PT${elapsedMilliseconds / 1_000}S`

      if (model.fullscreenAvailable !== renderedFullscreenAvailable) {
        renderedFullscreenAvailable = model.fullscreenAvailable
        if (model.fullscreenAvailable && fullscreenButton === null) {
          fullscreenButton = document.createElement('button')
          fullscreenButton.className = 'control'
          fullscreenButton.type = 'button'
          fullscreenButton.dataset.action = 'fullscreen'
          fullscreenButton.textContent = '全屏'
          fullscreenContainer.append(fullscreenButton)
        } else if (!model.fullscreenAvailable && fullscreenButton !== null) {
          fullscreenButton.remove()
          fullscreenButton = null
        }
      }

      if (model.state.laps !== renderedLaps) {
        renderedLaps = model.state.laps
        laps.replaceChildren()
        const orderedLaps = [...model.state.laps].sort((left, right) => right.index - left.index)
        for (const lap of orderedLaps) {
          const row = document.createElement('tr')
          row.dataset.lapRow = ''
          for (const text of [`#${String(lap.index).padStart(2, '0')}`, formatElapsed(lap.splitMs), formatElapsed(lap.totalMs)]) {
            const cell = document.createElement('td')
            cell.textContent = text
            row.append(cell)
          }
          laps.append(row)
        }

        const latest = orderedLaps[0]
        latestLap.textContent = latest === undefined
          ? '暂无计次'
          : `最近计次 #${String(latest.index).padStart(2, '0')} · ${formatElapsed(latest.splitMs)} · ${formatElapsed(latest.totalMs)}`
      }

      if (model.warning !== renderedWarning) {
        renderedWarning = model.warning
        warning.textContent = model.warning ?? ''
        warning.hidden = model.warning === null
      }
    },
    onAction(handler) {
      handlers.add(handler)
      return () => handlers.delete(handler)
    },
  }
}
