# GitHub Pages Automatic Deployment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish the stopwatch at `https://jianhuowang.github.io/clock_miaobiao_/` and automatically test, build, and deploy every push to `main`.

**Architecture:** Vite builds the static application into `dist/` with the repository path as its public base. A GitHub Actions workflow applies the existing test and type/build gates, uploads `dist/` as a native Pages artifact, and deploys it through the `github-pages` environment. Deployment configuration is protected by contract tests that read the workflow and documentation as raw assets.

**Tech Stack:** TypeScript 7, Vite 8, Vitest 4, npm, GitHub Actions, GitHub Pages

## Global Constraints

- Repository `jianhuowang/clock_miaobiao_` remains public.
- Production deploys only from `main`.
- Use the free GitHub Pages project URL; do not add a custom domain.
- Do not commit `dist/` or create a `gh-pages` branch.
- A failed install, test, or build must prevent deployment and preserve the current live site.
- Preserve unrelated untracked files in `C:\Documents\water_program`.

---

### Task 1: Add the Tested Pages Build and Deployment Contract

**Files:**
- Create: `src/deployment.test.ts`
- Create: `.github/workflows/deploy-pages.yml`
- Modify: `vite.config.ts`

**Interfaces:**
- Consumes: existing `npm test`, `npm run build`, `dist/`, and the `main` branch.
- Produces: Vite public base `/clock_miaobiao_/` and a `github-pages` deployment whose output URL is exposed by the `deployment` step.

- [ ] **Step 1: Write the failing deployment contract tests**

Create `src/deployment.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import workflow from '../.github/workflows/deploy-pages.yml?raw'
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
})
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' test -- src/deployment.test.ts
```

Expected: FAIL because `.github/workflows/deploy-pages.yml` does not exist, or because the current Vite base is `./`.

- [ ] **Step 3: Set the GitHub Pages project base**

Change `vite.config.ts` to:

```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: '/clock_miaobiao_/',
  test: {
    environment: 'jsdom',
    clearMocks: true,
  },
})
```

- [ ] **Step 4: Add the official Pages workflow**

Create `.github/workflows/deploy-pages.yml`:

```yaml
name: Deploy stopwatch to GitHub Pages

on:
  push:
    branches: ['main']
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - name: Check out repository
        uses: actions/checkout@9c091bb21b7c1c1d1991bb908d89e4e9dddfe3e0 # v7
      - name: Set up Node.js
        uses: actions/setup-node@48b55a011bda9f5d6aeb4c2d9c7362e8dae4041e # v6
        with:
          node-version: 22.12.0
          cache: npm
      - name: Install dependencies
        run: npm ci
      - name: Run tests
        run: npm test
      - name: Build production site
        run: npm run build
      - name: Configure GitHub Pages
        uses: actions/configure-pages@45bfe0192ca1faeb007ade9deae92b16b8254a0d # v6
      - name: Upload GitHub Pages artifact
        uses: actions/upload-pages-artifact@fc324d3547104276b827a68afc52ff2a11cc49c9 # v5
        with:
          path: './dist'
      - name: Deploy GitHub Pages
        id: deployment
        uses: actions/deploy-pages@cd2ce8fcbc39b97be8ca5fce6e763baed58fa128 # v5
```

- [ ] **Step 5: Run the focused test and verify GREEN**

Run:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' test -- src/deployment.test.ts
```

Expected: PASS, 1 file and 3 tests.

- [ ] **Step 6: Build and verify repository-prefixed assets**

Run:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' run build
Select-String -Path dist\index.html -Pattern '/clock_miaobiao_/assets/'
```

Expected: build exits 0, and `dist/index.html` contains JavaScript and CSS URLs beginning with `/clock_miaobiao_/assets/`.

- [ ] **Step 7: Commit the deployment automation**

```powershell
git add -- src/deployment.test.ts vite.config.ts .github/workflows/deploy-pages.yml
git commit -m "ci: deploy stopwatch to GitHub Pages"
```

### Task 2: Document the Live Site and One-Time Activation

**Files:**
- Modify: `src/deployment.test.ts`
- Modify: `README.md`

**Interfaces:**
- Consumes: the production Pages URL and workflow from Task 1.
- Produces: discoverable live and embed links plus the exact one-time Pages activation path.

- [ ] **Step 1: Add a failing documentation contract**

Update the imports and append a test in `src/deployment.test.ts`:

```diff
 import { describe, expect, it } from 'vitest'
 import workflow from '../.github/workflows/deploy-pages.yml?raw'
+import readme from '../README.md?raw'
 import viteConfig from '../vite.config'
```

Append inside the existing `describe` block:

```ts
  it('documents the live site, embed URL, and activation setting', () => {
    expect(readme).toContain('https://jianhuowang.github.io/clock_miaobiao_/')
    expect(readme).toContain('https://jianhuowang.github.io/clock_miaobiao_/?embed=1')
    expect(readme).toContain('Settings → Pages → Build and deployment → Source → GitHub Actions')
  })
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' test -- src/deployment.test.ts
```

Expected: FAIL because README does not contain the production URL and activation path.

- [ ] **Step 3: Add the online access section**

Insert after the README introduction:

```markdown
## 在线访问

- 秒表：https://jianhuowang.github.io/clock_miaobiao_/
- 嵌入模式：https://jianhuowang.github.io/clock_miaobiao_/?embed=1
```

Replace the iframe example `src` value with:

```html
src="https://jianhuowang.github.io/clock_miaobiao_/?embed=1"
```

Append this deployment section:

```markdown
## 自动部署

合入 `main` 的提交会由 GitHub Actions 自动运行测试、构建并发布 `dist/`。首次启用时，在仓库中选择 `Settings → Pages → Build and deployment → Source → GitHub Actions`；此后不需要手工上传构建文件。
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' test -- src/deployment.test.ts
```

Expected: PASS, 1 file and 4 tests.

- [ ] **Step 5: Commit deployment documentation**

```powershell
git add -- src/deployment.test.ts README.md
git commit -m "docs: add stopwatch live site instructions"
```

### Task 3: Verify, Publish, and Activate

**Files:**
- Verify: all tracked files on `codex/github-pages-deploy`
- External setting: repository `Settings → Pages`

**Interfaces:**
- Consumes: Tasks 1 and 2 plus the GitHub repository administrator session.
- Produces: a merged `main` workflow and the public Pages deployment.

- [ ] **Step 1: Run the complete local quality gate**

Run:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' test
& 'C:\Program Files\nodejs\npm.cmd' run typecheck
& 'C:\Program Files\nodejs\npm.cmd' run build
git diff --check
git status --short --branch
```

Expected: 6 test files and 85 tests pass; typecheck and build exit 0; diff check is empty; only the four pre-existing unrelated untracked files remain.

- [ ] **Step 2: Push the deployment branch**

Run:

```powershell
git push -u origin codex/github-pages-deploy
```

Expected: remote branch is created and Git prints a Pull Request URL.

- [ ] **Step 3: Enable GitHub Actions as the Pages source**

In `https://github.com/jianhuowang/clock_miaobiao_/settings/pages`, select:

`Build and deployment → Source → GitHub Actions`

Expected: the Pages settings page reports GitHub Actions as the publishing source.

- [ ] **Step 4: Create and merge the deployment Pull Request**

Open:

`https://github.com/jianhuowang/clock_miaobiao_/compare/main...codex/github-pages-deploy?expand=1`

Use title:

`ci: 自动部署秒表到 GitHub Pages`

Use body:

```markdown
## 内容

- 使用 GitHub Actions 自动测试、构建并部署 `main`
- 配置 GitHub Pages 项目路径
- 补充线上地址和部署说明

## 验证

- [x] 85 项自动化测试通过
- [x] TypeScript 类型检查通过
- [x] Vite 生产构建通过
- [x] 构建资源使用 `/clock_miaobiao_/` 基础路径
```

Expected: PR reports no merge conflicts and is merged into `main`.

- [ ] **Step 5: Monitor the first deployment**

Open:

`https://github.com/jianhuowang/clock_miaobiao_/actions/workflows/deploy-pages.yml`

Expected: `Deploy stopwatch to GitHub Pages` completes successfully and its deployment URL is `https://jianhuowang.github.io/clock_miaobiao_/`.

- [ ] **Step 6: Verify the live site**

Open both URLs:

- `https://jianhuowang.github.io/clock_miaobiao_/`
- `https://jianhuowang.github.io/clock_miaobiao_/?embed=1`

Expected: both return the stopwatch UI; CSS and JavaScript load; start, pause, continue, lap, reset, refresh recovery, and embed layout work.

- [ ] **Step 7: Synchronize and clean local Git state after merge**

Run from `C:\Documents\water_program`:

```powershell
git switch main
git pull --ff-only origin main
git branch -d codex/github-pages-deploy
git fetch origin --prune
```

Expected: local `main` tracks `origin/main`, the local deployment branch is removed safely, and unrelated untracked files remain untouched.
