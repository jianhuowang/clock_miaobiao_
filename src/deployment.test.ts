import { describe, expect, it } from 'vitest'
import workflow from '../.github/workflows/deploy-pages.yml?raw'
import readme from '../README.md?raw'
import viteConfig from '../vite.config'

describe('GitHub Pages deployment contract', () => {
  it('builds assets for the repository project path', () => {
    expect(viteConfig).toMatchObject({ base: '/clock_miaobiao_/' })
  })

  it('deploys only main automatically and supports manual runs', () => {
    expect(workflow).toContain("branches: ['main']")
    expect(workflow).toContain('workflow_dispatch:')
    expect(workflow).toContain('contents: read')
    expect(workflow).toContain('pages: write')
    expect(workflow).toContain('id-token: write')
  })

  it('tests and builds before publishing only dist', () => {
    const testPosition = workflow.indexOf('run: npm test')
    const buildPosition = workflow.indexOf('run: npm run build')
    const deployPosition = workflow.indexOf('uses: actions/deploy-pages@')

    expect(testPosition).toBeGreaterThan(-1)
    expect(buildPosition).toBeGreaterThan(testPosition)
    expect(deployPosition).toBeGreaterThan(buildPosition)
    expect(workflow).toContain("path: './dist'")
  })

  it('documents the live site, embed URL, and activation setting', () => {
    expect(readme).toContain('https://jianhuowang.github.io/clock_miaobiao_/')
    expect(readme).toContain('https://jianhuowang.github.io/clock_miaobiao_/?embed=1')
    expect(readme).toContain('Settings → Pages → Build and deployment → Source → GitHub Actions')
  })
})
