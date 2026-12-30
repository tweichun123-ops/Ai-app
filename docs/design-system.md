# Nexis 视觉与体验设计规范

> **定调风格**：柔雾玫瑰白 × 雕塑浮层苹果风（Sculpted Blush-Rose Apple Editorial，v0.6.0）  
> **参考气质**：曲面浮层结构骨架（Ref 2）× 通透柔雾玫瑰白配色（Ref 1）× Apple HIG 流畅动效  
> **目标人群**：24–40 岁都市青中年女性，重视审美洁净度、情绪分寸感与实用成长价值  
> **Token 唯一事实源**：[`mobile/src/theme/theme.ts`](../mobile/src/theme/theme.ts)

---

## 1. 色彩系统（Color Tokens）

| 语义层级 | Token | 色值 | 使用场景 |
| --- | --- | --- | --- |
| 画布底色 | `colors.bg` | `#FAF7F8` | 全端背景，通透柔雾奶白 |
| 主卡片纸面 | `colors.surface` | `#FFFFFF` | 曲面浮层底页、聊天对方气泡、主内容卡 |
| 轻纸面 | `colors.surfaceSubtle` | `#FDFBFC` | 选中态卡片、交替旅程卡 |
| 柔灰玫瑰色块 | `colors.surfaceMuted` | `#F3EEF0` | 指标条（`MetricStrip`）、无边框胶囊、未选 Tab |
| 柔雾强调面 | `colors.surfaceAccent` | `#F9EFF3` | 状态标签、表达建议底色 |
| 顶部雾感渐变 | `heroWashTop` / `heroWashBottom` | `#F7E9F0` → `#FAF7F8` | 登录页柔雾氛围背景 |
| 海报渐变 | `posterTop` / `posterBottom` | `#FBF6F8` → `#F2E9ED` | 3:4 分享海报底色 |
| 品牌主色 | `colors.primary` | `#B55675` | 主按钮、语音通话按钮、用户气泡、悬浮底栏激活态 |
| 主色按压 | `colors.primaryPressed` | `#9A4360` | 主按钮 pressed 反馈 |
| 主色深字 | `colors.primaryText` | `#8F3B58` | 链接、主色文字标签、状态胶囊文字 |
| 辅助点缀 | `colors.accent` | `#9C6B7C` | 进度点、装饰细线 |
| 辅助深字 | `colors.accentText` | `#7D4C5E` | overline、副标题、稀有度文字 |
| 正文墨黑 | `colors.ink` | `#1C191B` | 标题、正文、图标 |
| 次级文本 | `colors.inkSecondary` | `#5D555A` | 说明文、译文、未选 Tab |
| 弱提示字 | `colors.inkMuted` | `#8D8489` | 时间戳、页脚、指标标签 |
| 常规分割线 | `colors.border` | `#EFE8EB` | 卡片描边、列表分隔细线 |
| 强分割线 | `colors.borderStrong` | `#DFD5D9` | 指标竖线、分页点未选态、输入框描边 |
| 危急提示 | `colors.danger` / `dangerSoft` | `#C24653` / `#FAECEE` | 报错提示、挂断按钮柔底 |
| 曜石黑容器 | `colors.appleDark` | `#18181B` | 悬浮底栏（`SculptedDock`）、激活分类胶囊、高阶 CTA |

> **硬约束**：除 `theme.ts` 与海报 Canvas 绘制层外，UI 组件与屏幕文件不得硬编码界面颜色；生产代码保持 **零 SVG**（`react-native-svg` 已全部移除并卸载依赖）。

---

## 2. 字体与排版层级（Serif + Sans Editorial）

零新增字体包依赖，利用系统衬线与无衬线构建杂志阅读节奏：

- **衬线字体（`fonts.serif`）**：Web 使用 `Georgia, 'Noto Serif SC', 'Songti SC', 'STSong', serif`；iOS 使用 `Georgia`；Android 使用 `serif`。
- **无衬线字体（`fonts.sans`）**：Web 使用 `-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`；原生端使用系统默认字体。

| 预设 | 字体族 | 字号 / 行高 | 字重 / 字距 | 用途 |
| --- | --- | --- | --- | --- |
| `typography.brand` | Serif | 28 / 34 | 600 / 1.2 | 登录页 `Nexis` 标识 |
| `typography.display` | Serif | 24 / 32 | 600 / 0.3 | 页面一级标题（衣橱、会员、详情） |
| `typography.h1` | Serif | 20 / 28 | 600 / 0.2 | 角色名、模块主标题、空态问候 |
| `typography.h2` | Sans | 16 / 23 | 600 | 卡片标题、弹窗节标题 |
| `typography.h3` | Sans | 14 / 20 | 600 | 列表小标题、分组名 |
| `typography.quote` | Serif (Italic) | 15 / 24 | 400 | 外语开场台词、海报金句 |
| `typography.body` | Sans | 14 / 22 | 400 | 常规正文 |
| `typography.bodyMuted` | Sans | 13 / 20 | 400 | 辅助说明与中文译文 |
| `typography.caption` | Sans | 12 / 18 | 400 | 元信息、页脚注脚 |
| `typography.overline` | Sans | 11 / 16 | 600 / 1.0 | 栏目眉标、标签词 |

数值显示（心动值、KPI、倒计时、价格）统一建议开启 `fontVariant: ['tabular-nums']`。

---

## 3. 表面、边框与微交互原则

1. **用色阶分层，而非彩色硬边框**：禁止使用 `1px` 绿框/红框包裹普通卡片、通知条、标签或海报徽章。用 `surfaceAccent` / `surfaceWarm` / `surfaceMuted` 柔底表达强调；选中卡片仅使用克制的墨黑细线（`colors.ink`，`1.5px`）或浅色阶差。
2. **禁止过度嵌套卡片**：单屏容器嵌套不超过 2 层，留出呼吸感。
3. **统一按压反馈**：所有可点击元素均应提供 `pressed` 状态（`pressFeedback = { opacity: 0.78 }`，主按钮切换 `primaryPressed` 并配合 `scale: 0.99`）。
4. **场景图片柔化**：专属约会与语言封面均使用低饱和 35mm 胶片风实拍素材（见第 5 节），仅叠加极轻暖白遮罩或底部暗色阅读渐变，确保与暖白画布无缝融合。
5. **响应式断点**：
   - `WardrobeScreen`：`width >= 640` 左右分栏，窄屏上下堆叠（大图置顶 + 2 列商品卡）。
   - `CustomizationWizardScreen`：`width >= 680` 左右分栏，窄屏上下堆叠。
6. **3:4 分享海报**：Web Canvas（900×1200）与 `ShareCardModal` 均采用 `poster_linen.jpg` 手工棉麻纸底、圆角徽章与底卡、双层细线画框、衬线标题与外语引文、陶土细短线；周报前端展示名称为「每周学习手记」。

---

## 4. 消费端纯净度与文案边界

- **首屏聚焦**：登录页默认折叠手机号验证码表单（仅在 `expired` 或用户点击「手机号登录」时展开），首屏专注角色试听与一键体验。
- **隐藏技术痕迹**：聊天气泡移除「AI 回复」字样；仅在离线降级或引用记忆时保留低调说明。
- **内部工具收纳**：消费者「每日计划与邀请」弹窗仅保留「每日计划」「邀请与账号」2 个 Tab；「增长数据看板（演示）」收纳至「聊天设置」底部入口。
- **语气边界**：保持都市轻熟伴侣感——保留「心动值」「专属约会」情感锚点，清除 `♥`、`✦`、emoji、`宝箱`、`VIP`、`霸总`、`小仙女`、`宝贝` 等过度游戏化或油腻表达。

---

## 5. 编辑风视觉素材体系（Banana3）

统一索引文件：[`mobile/src/theme/assets.ts`](../mobile/src/theme/assets.ts)。

| 类别 | 文件 | 尺寸 / 比例 | 使用位置 |
| --- | --- | --- | --- |
| 专属约会场景 | `scene_tokyo.jpg` / `scene_paris.jpg` / `scene_coast.jpg` | `1200×675`（16:9） | `Scenery.tsx`（约会卡片、故事页、聊天背景） |
| 穿搭影棚单品图（v0.3.0 重绘） | `outfit_suit.jpg` / `outfit_sweater.jpg` / `outfit_shirt.jpg` / `outfit_denim.jpg` | `600×800`（3:4） | `WardrobeScreen.tsx`、`OutfitDetailScreen.tsx`（买手店自然光静物陈列） |
| 三语旅程封面 | `journey_en.jpg` / `journey_ja.jpg` / `journey_ko.jpg` | `1200×675`（16:9） | `JourneyScreen.tsx`（双人旅程顶部封面） |
| 海报与信笺棉麻纸底 | `poster_linen.jpg` | `900×1200`（3:4） | `ShareCardModal.tsx`、`poster.ts`、`LifePanel.tsx`（30 天来信信笺）、`Collection.tsx`（手记卡面） |
| 会员静物头图 | `vip_banner.jpg` | `1200×675`（16:9） | `SubscriptionScreen.tsx` |
| 品牌图标与站点图标（v0.5.0 重调色） | `icon.png` / `favicon.png` | `512×512` / `64×64` | `mobile/app.json`（保留 Banana3 棉麻纸面压纹肌理：曜石炭黑 `N` + 烟粉玫瑰圆点 + 柔雾奶白纸底） |
| 角色原画与职业图鉴 | `companions.jpg`（v0.3.0 重绘）/ `careers.jpg`（v0.3.1 重绘） | `1254×1254` | `Character.tsx`、`Collection.tsx`、`LifePanel.tsx`（保持 3×2 五官对齐；移除 35mm 真人肖像上的矢量闭眼遮罩） |
| 独立透明试穿贴图、羽化头像与景深背景（v0.3.1–v0.4.0） | `wardrobe_suit/sweater/shirt/denim.png` / `head_*.png` / `backdrop_*.png` | `512×512` / `418×360` / `418×417` | `Character.tsx`（纯 `View` + `Image` 零 SVG 分层合成，预烘焙柔和下颌阴影与换装淡入） |

**素材生成约束**：暖白/柔雾粉/烟粉玫瑰/低饱和胶片色调；无画面内文字、水印、霓虹紫粉或塑料 3D 光泽；场景、单品与静物图不出现人脸。

### 5.1 Apple HIG 按钮与分段控制规范（v0.3.0）

统一组件：[`mobile/src/components/AppleButton.tsx`](../mobile/src/components/AppleButton.tsx)（`GradientButton.tsx` 亦直接委托给 `AppleButton`）。

- **`AppleButton` 6 种语义样式**：`filled`（烟粉玫瑰实心主操作）、`tinted`（11% 主色浅底无边框次操作）、`gray`（6% 墨黑浅底中性操作）、`plain`（无底色文字动作 / 导航 `‹` 返回）、`destructive`（柔红浅底危险操作如挂断）、`premium`（`#18181B` 曜石黑高阶 CTA）。
- **尺寸与形态**：默认全胶囊（`radius.pill`），输入框旁操作可用 `rounded`；`lg` 50px / `md` 42px / `sm` 34px；紧凑字距（`-0.1` 至 `-0.2`）；非 `plain` 按压缩放 `scale: 0.975`、`opacity: 0.82`，`plain` 按压 `opacity: 0.42`。
- **`SegmentedControl`**：模拟 iOS `UISegmentedControl`，浅灰轨道（`segmentedTrack`）+ 白色轻投影选中滑块，用于登录语言、旅程语种（支持待复习角标）、旅程 4 栏、来信 3 栏、计划弹窗 2 栏及订阅计费周期。

### 5.2 雕塑浮层组件与优雅交互规范（v0.4.0）

- **零 SVG 渲染引擎**：`Character.tsx` 与 `Portrait.tsx` 完全移除 `react-native-svg`，改用原生 `View` / `Image` / `Animated.View` + `head_*.png` 羽化图层，保持全端零 SVG 依赖。
- **指标条（[`MetricStrip.tsx`](../mobile/src/components/MetricStrip.tsx)）**：圆角浅灰玫瑰底 + 竖向细线分割 + 等宽数字，用于 `JourneyScreen`（4 列成长数据）、`WardrobeScreen`、`OutfitDetailScreen`、`SubscriptionScreen`、`CustomizationWizardScreen` 预览卡、`GrowthModal` 与 `StudyPanel`。
- **悬浮胶囊底栏（[`SculptedDock.tsx`](../mobile/src/components/SculptedDock.tsx)）**：曜石黑浮层胶囊 + 烟粉玫瑰激活态，挂载于 `WardrobeScreen` 与 `JourneyScreen` 总览页（聊天页保留键盘输入空间不叠加底栏）。
- **滑动试穿与语音切入**：`WardrobeScreen` 支持横向分页滑动试穿、缩放透明度插值、左右半透箭头与圆形单品缩略图联动；`VoiceCallScreen` 采用 `fade_from_bottom` 转场、弹性进出场动效（兼容减弱动态效果）、同心圆呼吸光环与 5 柱声波指示条。

### 5.3 全端雕塑浮层收口与苹果微交互（v0.5.0）

- **次级页面与弹窗收口**：`SubscriptionScreen` 采用全出血头图 + 悬浮毛玻璃 `‹` 与心动值胶囊 + 30px 曲面底页 + 3 列 `MetricStrip` + 无边框色阶方案卡（`eternal_vow` 使用曜石黑描边与 `premium` CTA）；`CustomizationWizardScreen` 增加毛玻璃圆形返回、200ms 淡入上移步进动画（尊重减弱动态效果）、曜石黑激活胶囊、4px 烟粉玫瑰性格进度条及 4 列 `MetricStrip` 预览卡；`GrowthModal`、`ShareCardModal`、`LifePanel`、`GrowthDashboardPanel`、`Collection` 统一柔雾奶白色阶与 `‹` 返回符号。
- **核心微交互**：`LoginScreen` 切换搭档/语种时增加 200ms 交叉缩放过渡与 4 柱动态声波试听条；`WardrobeScreen` 在 ≤ 4 套单品且无初始项时改为等分 4 列圆形缩略图避免 390px 裁切；`ChatScreen` `语音通话` 按钮内置 4 柱白色微声波，底部弹窗补齐 iOS grabber 抓手与 `radius.sheet` / `shadows.sheet`。

### 5.4 审计收口与长双向养成界面（v0.6.0）

- **双向养成面板（[`MutualBondPanel.tsx`](../mobile/src/components/MutualBondPanel.tsx)）**：沿用零 SVG 雕塑浮层规范——包含 `MutualLink` 入口卡、3 列 `MetricStrip`（`表达力` / `陪伴节奏` / `共鸣度`）、动态气候胶囊与 `mirrorNote`、可无限循环的三轨约定卡与 3 段进度条、匿名可选 `同频微光广场`（EN/JA/KO 筛选与 `同频共鸣`）。
- **彻底卸载 SVG 与暖米色收敛**：`mobile/package.json` 已卸载 `react-native-svg`；`Scenery.tsx`、`Collection.tsx`、`poster.ts` 残留暖米白遮罩全部统一为 `rgba(250, 247, 248, ...)`；`StudyPanel` 改用 `MetricStrip`；`Timeline.tsx` 与 `Reminders.tsx` 选中胶囊统一使用 `colors.appleDark`；`CustomizationWizardScreen.tsx` 窄屏合并为统一单滚动流（`narrowScroll`）。

---

## 6. PR 视觉自检清单

- [ ] 无新增硬编码界面色值（均来自 `colors.*`）。
- [ ] 无彩色 1px 硬边框包裹通知条、徽章或非选中卡片。
- [ ] 所有标题/外语金句使用 `fonts.serif` / `typography`，正文保持系统无衬线。
- [ ] 无 `♥`、`✦`、`🔥`、`❄️`、`♪`、`宝箱`、`霸总`、`小仙女`、`宝贝`。
- [ ] 可点击控件具备 `pressed` 反馈；窄屏（390px）无挤压与溢出。
- [ ] 所有新增图片经过尺寸压缩并在移动端预览加载成功（`naturalWidth > 0`）。
- [ ] `backend` 全量测试、`tsc --noEmit`、`expo export --platform web` 与浏览器预览均通过。
