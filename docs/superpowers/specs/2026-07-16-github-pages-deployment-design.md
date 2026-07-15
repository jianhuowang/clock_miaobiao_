# GitHub Pages 自动部署设计

## 目标

将专业秒表作为 GitHub Pages 项目站点公开发布，并在代码合入 `main` 后自动完成测试、构建与上线。使用 GitHub 免费提供的项目站点地址，不购买或配置自定义域名。

预期地址：

`https://jianhuowang.github.io/clock_miaobiao_/`

## 约束

- 仓库 `jianhuowang/clock_miaobiao_` 保持公开，以使用 GitHub Free 的 Pages 能力。
- 应用是 Vite 构建的纯静态站点，不增加后端、数据库、登录或付费服务。
- 只有 `main` 可以发布生产站点。
- 发布失败不能替换当前正常站点。
- 本轮不配置自定义域名。

## 方案选择

采用 GitHub Actions 官方 Pages 发布流程，而不提交 `dist/` 或维护 `gh-pages` 分支。原因：

- Vite 需要构建步骤，GitHub Actions 可以直接生成并上传 `dist/`。
- 编译产物不进入 Git 历史，仓库只保存源代码和工作流。
- 每次合入 `main` 自动发布，也允许从 Actions 页面手动重跑。
- 使用 GitHub Pages 原生 artifact 和 deployment environment，发布状态可在仓库中追踪。

不采用的方案：

- `gh-pages` 分支：会增加机器生成分支和额外同步状态。
- Vercel、Cloudflare Pages：同样可用，但需要新增第三方平台授权，当前没有必要。

## 代码与配置变更

### Vite 基础路径

把 `vite.config.ts` 的 `base` 从相对路径改为：

```ts
base: '/clock_miaobiao_/'
```

这与 GitHub Pages 项目站点的仓库子路径一致，确保构建后的 JavaScript、CSS 和图标从正确地址加载。

### GitHub Actions 工作流

新增 `.github/workflows/deploy-pages.yml`，触发方式：

- push 到 `main`
- `workflow_dispatch` 手动触发

工作流按顺序执行：

1. checkout 当前提交。
2. 安装与项目兼容的 Node.js 运行时并启用 npm 缓存。
3. 使用 `npm ci` 严格按锁文件安装依赖。
4. 运行 `npm test`；失败立即停止。
5. 运行 `npm run build`；该命令包含 TypeScript 类型检查，失败立即停止。
6. 配置 GitHub Pages，上传 `dist/` artifact。
7. 通过 `github-pages` environment 发布 artifact。

权限保持最小化：

- `contents: read`
- `pages: write`
- `id-token: write`

同一时间只保留最新一次 Pages 部署，避免旧提交晚于新提交上线。第三方 Actions 使用官方示例中的固定提交 SHA，并保留版本注释，以降低供应链漂移风险。

### 文档

更新 README，增加：

- 线上访问地址
- 自动部署触发条件
- GitHub Pages 一次性启用路径

## 一次性仓库设置

工作流合入 `main` 后，仓库管理员在 GitHub 执行一次：

`Settings → Pages → Build and deployment → Source → GitHub Actions`

此后无需手工上传 `dist/`。每次合并到 `main` 都会自动运行工作流。

## 验证与验收

本地提交前：

- `npm test`
- `npm run typecheck`
- `npm run build`
- 检查 `dist/index.html` 的资源路径包含 `/clock_miaobiao_/`

GitHub 端：

- Actions 工作流成功。
- deployment environment 返回预期 Pages URL。
- 线上首页返回成功状态并加载 CSS、JavaScript。
- 秒表开始、暂停、继续、单圈、重置和刷新恢复可用。
- `?embed=1` 页面可正常加载。

## 失败与回滚

- 测试、安装或构建失败时不执行部署，当前线上版本保持不变。
- Pages 权限或设置错误时，工作流会在部署步骤明确失败，可修正设置后手动重跑。
- 新版本上线后若发现问题，通过 PR 回退有问题的提交；回退合入 `main` 后自动重新部署。

## 官方依据

- Vite 静态部署指南：https://main.vite.dev/guide/static-deploy
- GitHub Pages 发布源配置：https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- GitHub Pages 说明与默认域名：https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages
