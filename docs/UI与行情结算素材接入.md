# UI 与行情结算素材接入

更新：2026-11-26。项目位置：`D:/FX`。

**后续更新：** 背景、边框、控件状态与 K 线皮肤已由新增 88 文件素材包补齐；结算与终局视觉调整后 69 个文件用于现有界面，19 个保留备用。每日结算与终局现采用久留美与清晰账单的组合，停用桌面大线稿、背景横线、日期印章和空白借款动画框。当前状态见 [UI图表补充素材接入](UI图表补充素材接入.md)，本页保留前一批 24 文件的历史接入记录。

## 本次交付

用户提供的两批素材共 **24 个源文件**已复制到 `public/assets/`，另生成 **1 张奶白粉色面板派生纹理**。界面已经使用 Logo、操作图标、面板纹理、图表装饰和行情/交易/结算特效。背景插画、正式九宫格边框、控件状态皮肤与数据图表皮肤仍待制作，详见 [UI 场景与图表补充美术需求](UI场景与图表补充美术需求.md)：共 35 项资源组，每组包含明确数量、文件名、尺寸、切片与完整中文提示词。

“柱体”包含 **K 线蜡烛实体/影线** 和 **成交量柱** 两类。前者目前继续按真实 OHLC 用 Canvas 绘制；后者尚无 `volume` 数据及渲染功能，文档列出了素材规格和未来数据接入条件。

## 来源与运行路径

| 来源 | 复制目标 | 数量 |
| --- | --- | ---: |
| `work/UI像素资源包/ui/` | `public/assets/ui/` | 14 |
| `work/market-settlement-pixel-assets/market/` | `public/assets/market/` | 5 |
| `work/market-settlement-pixel-assets/settlement/` | `public/assets/settlement/` | 5 |
| 从原面板纹理派生 | `public/assets/ui/textures/panel-pink.webp` | 1 |

原 `panel.webp` 是不透明深紫 RGB 图。准备脚本依据其亮度映射为奶白/樱粉色，输出无损 `panel-pink.webp`；源文件与复制后的原版都保留。`ui.texture.panel` 的运行路径指向粉色版本。

重做资源准备：使用已安装 Pillow 的 Python 执行 `python scripts/prepare-ui-assets.py`。脚本会重新复制同名运行文件并重建粉色派生图；需要保留后续手工修改时先备份。处理记录位于 `public/assets/ui/preparation.json`。

## UI 素材实际用途

| 资源 | 当前用途 |
| --- | --- |
| `logo-mark.svg` | 顶栏 FX 标记 |
| `caret-up.svg` / `caret-down.svg` | 六币种行情涨跌箭头 |
| `close.svg` | 设置、事件弹窗、错误提示关闭操作 |
| `plus.svg` | 持仓加仓按钮 |
| `warning.svg` | 接近强平风险提示 |
| `lock.svg` | 最后一搏不可用状态 |
| `play.svg` | 继续游戏操作、交易运行状态 |
| `pause.svg` | 暂停与结算状态 |
| `reset.svg` | 开始新局操作 |
| `sound.svg` / `mute.svg` | 文件已就位，预留给未来音频功能；当前没有音频开关 |
| `textures/panel.webp` | 原图保留 |
| `textures/panel-pink.webp` | 主界面与面板的浅粉纹理 |
| `overlays/scanlines.png` | 图表底部低透明扫描线装饰 |

小图标用 `UiIcon` 统一读取清单。图标自身不重复提供按钮名称，操作名称继续由文字与无障碍标签表达。现有 CSS 台阶边框和按钮外观是暂用样式，不能计为正式边框素材已交付。

## 序列帧尺寸与触发

这些 WebP **都是横向图集，文件本身只有一帧**。`AssetEffect` 从 manifest 读取单帧尺寸与帧数，通过 `FrameAnimation` 裁出一格；不能直接把整张图作为普通图片缩进容器。

| 资源键 | 单帧尺寸 | 格数 | 实际图集尺寸 | 触发位置 |
| --- | --- | ---: | --- | --- |
| `market.effect.pricePulse` | 128×128 | 8 | 1024×128 | 图表出现记录后，切币/切周期/新增基础 K 线时播放；零收益回执也复用 |
| `market.effect.volumeBurst` | 256×256 | 12 | 3072×256 | 当前观察币种出现相关价格冲击事件时播放粒子 |
| `market.effect.liquidationFlash` | 768×432 | 6 | 4608×432 | 强平回执背后的冲击框 |
| `settlement.effect.success` | 768×512 | 12 | 9216×512 | 盈利反馈、目标达成的每日结算 |
| `settlement.effect.failure` | 768×512 | 10 | 7680×512 | 亏损反馈、目标未达成的每日结算、本局结束 |
| `settlement.effect.debtWarning` | 512×256 | 6 | 3072×256 | 当日结算确有新增借款时 |
| `settlement.effect.rewardParticles` | 256×256 | 10 | 2560×256 | 盈利反馈与目标达成结算 |

当前按 12fps 播放一次，完成后停在末格；每个新反馈或新事件重新建立播放实例。`volumeBurst` 是冲击粒子，**没有表示成交量数值**。

其余三个静态素材：`market/effects/chart-glow.png` 已复制保留，因遮挡行情视觉已停用；普通与全屏图表统一使用无纹理奶白底和淡色数据网格。`market/effects/order-marker.svg` 为持仓图例箭头，做空持仓时旋转 180°；`settlement/effects/day-stamp.svg` 为结算日期框，实际 DAY 数字由程序填入。

## 动画与账务规则

- 盈亏和强平沿用现有大金额回执与久留美表情，增加提供的图集装饰。回执、按钮与金额在装饰层之上，图集不响应点击。结束当天时，交易回执不会用大图集挡住每日结算表格。
- 设置与后台暂停会停止相关序列；结算和终局特效也响应后台暂停。普通行情事件弹窗仍按既有规则保持行情继续运行。
- “减少动画与屏幕闪动”保留各图集的中间代表帧，关闭额外盈利粒子，仍显示准确金额、目标结果和新增借款说明。
- 每日成功/失败只由目标缺口决定，新增借债效果只由 `borrowedCents > 0` 决定。原有债务不会误触发“新增借款”。每日目标不从现金再次扣除，借款不增加交易本金。

## 验收与证据

运行 `pnpm test`、`pnpm run test:e2e` 与 `pnpm run build`。本轮覆盖素材解码尺寸、裁切、暂停/恢复、减少动画、真实交易反馈、目标达成/未达成、借债条件、还款操作及窄屏布局。

- 组件与逻辑测试：189 项。
- 浏览器测试：47 项。
- 生产构建：TypeScript 与 Vite。
- 图片证据：`work/ui-assets-evidence/`，包括 `pixel-ui-1366.png`、`pixel-ui-1024.png`、`pixel-ui-390.png`、`settlement-debt-1366.png`、`settlement-debt-390.png`、`settlement-success.png`、`liquidation-art.png`。

继续运行 `D:/FX/启动游戏.bat`，已打开的开发页面刷新即可查看。后续优先制作主背景、通用卡片/弹窗/对白框、按钮状态和蜡烛皮肤，再补场景及成交量柱皮肤。
