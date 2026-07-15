# 专业秒表

无广告、可全屏、支持单圈与刷新恢复的纯前端网页秒表。

## 在线访问

- 秒表：https://jianhuowang.github.io/clock_miaobiao_/
- 嵌入模式：https://jianhuowang.github.io/clock_miaobiao_/?embed=1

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
  src="https://jianhuowang.github.io/clock_miaobiao_/?embed=1"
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

## 浏览器验收

Microsoft Edge 149 已完成实际验收。Chrome、Firefox、Safari 以及各浏览器前一稳定版本列为上线前外部 QA；本文不宣称这些浏览器已经通过验收。

## 自动部署

合入 `main` 的提交会由 GitHub Actions 自动运行测试、构建并发布 `dist/`。首次启用时，在仓库中选择 `Settings → Pages → Build and deployment → Source → GitHub Actions`；此后不需要手工上传构建文件。
