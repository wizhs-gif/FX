# FX 战士久留美：最后一笔

一款以交易、每日目标和债务压力为核心的浏览器游戏。初始交易资金为 ¥1,000。

## 运行

需要 Node.js 和 pnpm。在项目目录执行：

```sh
pnpm install
pnpm dev
```

按照终端显示的地址打开游戏。也可以在 Windows 上双击 `启动游戏.bat`。

## 验证

```sh
pnpm test
pnpm build
```

`public/assets/` 是游戏使用的素材；`work/` 保存素材原件及制作过程文件。玩法、素材与验收说明见 `docs/`。

## GitHub Pages

`main` 分支更新后，GitHub Actions 会自动测试、构建并部署到 `https://wizhs-gif.github.io/FX/`。首次使用需要在仓库的 **Settings → Pages → Build and deployment** 中将 **Source** 设为 **GitHub Actions**。
