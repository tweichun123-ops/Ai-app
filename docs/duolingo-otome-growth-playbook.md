# Nexis × 多邻国 × 乙游 增长打法手册

本文档把 **多邻国（Duolingo）的习惯养成与俏皮召回机制** 与 **乙游（Otome Game）的角色羁绊、晒卡裂变与情绪价值** 结合，用于推动 Nexis 在 **英语 / 日语 / 韩语** 三语种用户群体的获客、激活、留存与变现增长。

## 1. 核心定位与差异化钩子

| 维度 | 传统语言 App（偏任务） | 传统 AI 陪伴/乙游（偏消费） | Nexis 组合拳 |
| --- | --- | --- | --- |
| 首登吸引力 | 测验 / 目标问卷（偏重） | 抽卡 PV / 角色立绘声优 | **6 角色乙游展示柜 + EN/JA/KO 开场白试听 + 1 秒直进试聊** |
| 留存驱动 | 连胜火苗 + 冻结卡 + 每日宝箱 | 七日签到 + 私人手记 + 专属约会 | **七日心动签到（第 3 天送冻结卡）+ 每日 3 小目标宝箱 + 无痛连胜** |
| 召回策略 | 俏皮拟人推送提醒 | 角色未读消息 / 约会邀请 | **隐私安全动态提醒（连续天数保卫 / 到期复习 / 新约会邀请）** |
| 裂变传播 | 年度/周度学习战报 | SSR 抽卡 / 剧情纪念卡晒图 | **900×1200（3:4 小红书比例）PNG 纪念卡 & 周度战报一键导出（含邀请码）** |

## 2. 功能与渠道投放映射

### 2.1 冷启动获客（小红书 / 抖音 / B 站角色切片）
- **落地承接**：`LoginScreen` 顶部的「6 位角色展示柜 + 语种切换 + 试听开场白」，点击「和「{角色}」1 秒试聊（{语种}）」直接携带 `avatarCode` + `language` 进入聊天，减少 5 步表单流失。
- **爆款选题公式（小红书图文）**：
  1. *反差学习流*：「背不完日语 N4？让日系温柔学长带我坐镰仓电车，3 句就学会买票约会」
  2. *晒卡纪念流*：「和韩系学长在汉江边吃拉面的双语纪念卡也太好看了吧（附 150 心动值兑换码）」
  3. *战报打卡流*：「我的第 7 天 Nexis 周报：连胜不断 + 集齐 3 张京都茶屋纪念卡！」
- **15 秒短视频脚本结构**：
  - `0-3s`：痛点钩子（「社恐不敢开口练韩语/日语？」）
  - `3-9s`：录屏展示点选角色 → 试听开场白 → 语音点抹茶/汉江拉面 → 解锁 SSR 纪念卡
  - `9-15s`：展示 3:4 PNG 海报 + 评论区/置顶邀请码引导（双方各得 `150 ♥`）

### 2.2 留存飞轮（D1 → D3 → D7 → D30）
- **七日心动签到（`checkin_stamps`）**：每天 1 次戳章，第 3 天直赠 **连胜冻结卡 ×1**，第 7 天直赠 **+150 ♥ 限定穿搭基金**，降低前期流失。
- **每日三小目标宝箱（`daily_quests`）**：完成「1 次每日陪伴 + 1 句外语练习/复习 + 2 轮聊天」开启 **+30 ♥ 宝箱**，把陪伴、学习、对话串成每日闭环。
- **连胜冻结卡（`STREAK_FREEZE_COST = 80 ♥`）**：借鉴多邻国最核心的“损失厌恶保护机制”——漏签 1 天自动消耗冻结卡守住连续天数，避免断签导致用户直接弃坑，同时成为心动值的高频消耗出口。
- **三语种双人旅程 + 艾宾浩斯复习（1/3/7 天）**：
  - 英语（`en-US`）：`train`（海边慢车）、`cafe`（雨天靠窗座）、`stars`（屋顶看星星）
  - 日语（`ja-JP`）：`ja_station`（镰仓电车与海风）、`ja_cafe`（京都抹茶茶屋）、`ja_hanabi`（夏日祭的烟花）
  - 韩语（`ko-KR`）：`ko_cafe`（弘大转角咖啡馆）、`ko_hanriver`（汉江晚风与拉面）、`ko_cinema`（深夜场电影散场）
  - 所有日语/韩语练习支持 **原生文字（假名/汉字/韩文）及罗马音** 双模式匹配，大幅降低零基础用户开口门槛。

### 2.3 隐私安全的拟人化召回（`backend/push.py`）
锁屏推送严格不泄露聊天原文、昵称与记忆本内容，按以下优先级动态生成：
1. **连续天数保卫（连胜 ≥ 2 天且今日未陪伴）**：「连续 N 天的陪伴记录今晚就满格啦，我已经在老地方等你两分钟了哦。」
2. **多语种到期复习**：「今天有 N 句外语复习到期啦，花一分钟跟我练完这句吧？」
3. **未赴约的专属约会**：「收到一封新的专属约会邀请，今晚有空一起赴约吗？」

## 3. 核心埋点、渠道归因与增长监测

以下新增事件已全部接入 `backend/analytics.py`（登录前事件走匿名接口 `POST /api/growth/public-events`，含白名单与 60 次/分钟限流；登录/试聊时自动将 `anonymous_id` 关联回正式/游客 `user_id`）：
- `landing_viewed`：落地页曝光（`props: {lang, template, channel, hasInvite}`）
- `invite_link_landed`：携带邀请码或分享链接访问落地页（`props: {channel, lang, template}`）
- `hero_preview_selected`：切换 6 位角色展示柜（`props: {template, lang, channel}`）
- `language_preview_selected`：切换 EN/JA/KO 语种预览（`props: {lang, template, channel}`）
- `voice_teaser_played`：登录页试听角色 EN/JA/KO 开场白（`props: {lang, template, channel}`，**已上线**）
- `checkin_claimed`：七日签到领取（`props: {day, kind}`）
- `daily_quest_chest_claimed`：每日三小目标宝箱开启（`props: {reward}`）
- `streak_freeze_purchased`：兑换连胜冻结卡（`props: {cost, total}`）
- `share_poster_downloaded`：Web 端分享或导出 3:4 PNG 海报（`props: {kind, mode}`）

### 3.1 投放与裂变归因参数
所有小红书 / 抖音 / 好友邀请落地链接支持以下参数（自动预填邀请码、默认角色与学习语种，并写入登录归因）：
- `?invite=NX...`（或路径 `/invite/NX...`）
- `?hero=jp_senior` / `?avatar=kr_college`
- `?lang=en-US|ja-JP|ko-KR`
- `?utm_source=xiaohongshu|douyin|share_card|referral`（或 `channel`）
- `?utm_campaign=...`

### 3.2 看板新增维度（`GET /api/users/{user_id}/growth/dashboard`）
- `multilingual`：EN / JA / KO 的账号数、练习句数、完成数、复习数与开场白试听数
- `otomeLoops`：落地访客数、落地→注册转化率、试听次数、7 日签到、每日宝箱、冻结卡兑换、海报导出次数
- `channels`：各获客渠道（如 `xiaohongshu` / `douyin` / `referral`）落地量、注册量与转化率 Top 8
- `heroPopularity`：各角色预览、试听与注册转化排行 Top 6
