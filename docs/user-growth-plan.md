# Nexis 用户增长项目方案

本文档定义 Nexis（AI 陪伴 + 轻口语练习应用）用户增长项目的指标体系、埋点规范、虚拟经济与 VIP 定价、A/B 实验清单以及看板验收方法。

## 1. 项目定位与北极星指标

- **目标市场**：中文用户优先（人民币定价、北京时间与用户设备本地时区兼容、支持微信/小红书图文分享文案）。
- **核心价值**：在无压力的情感陪伴与角色成长中完成高频口语练习与记忆沉淀。
- **北极星指标 — WAEC（Weekly Active Engaged Companions，周活跃深度陪伴用户数）**
  - 定义：过去 7 天内，产生至少 **3 次** 有效互动事件（`first_chat_message`、`chat_message_sent`、`voice_call_completed`、`daily_accompany_completed`、`journey_step_passed`、`spaced_review_completed`、`date_completed`）的去重用户数。

## 2. AARRR 漏斗与标准事件字典

所有事件通过 `backend/analytics.py` 写入 SQLite `growth_events` 表。严格禁止在 `props` 中写入 `text`、`transcript`、`message`、`phone`、`token` 等隐私/PII 字段。

| 阶段 | 事件名 | 触发时机 | 关键用途 |
| --- | --- | --- | --- |
| Acquisition / Referral | `referral_code_applied` | 新用户或已有账号成功绑定邀请码 | 追踪裂变转化与 K 因子 |
| Acquisition / Referral | `share_card_generated` | 生成双语纪念卡 / 约会卡 / 手记 / 名片分享内容 | 衡量分享意愿 |
| Acquisition / Referral | `share_card_copied` | 用户复制分享文案或调起系统分享 | 衡量真实外发动作 |
| Activation | `auth_guest_start` | 点击「1 秒游客试聊」创建游客账号 | 降低首登阻力转化 |
| Activation | `auth_code_sent` | 发送短信验证码 | 监控 OTP 发送成功率 |
| Activation | `auth_login_success` | 手机号验证码登录成功 | 注册与回流基线 |
| Activation | `account_phone_bound` | 游客绑定手机号升级正式账号 | 衡量游客转正率 |
| Activation | `onboarding_step_viewed` | 浏览 5 步定制向导某一步 | 定位定制页流失节点 |
| Activation | `onboarding_completed` | 完成定制并保存搭档偏好 | 激活漏斗关键节点 |
| Activation | `onboarding_quick_start` | 游客默认开聊或跳过定制直达聊天 | 对比快启 vs 精定转化 |
| Activation | `first_chat_message` | 账号首次发出聊天消息 | 核心 Aha Moment |
| Activation | `voice_call_completed` | 完成至少 1 轮的语音通话并挂断 | 高价值互动转化 |
| Retention | `daily_accompany_completed` | 完成当前角色当日陪伴抉择 | 衡量 D1-D30 陪伴习惯 |
| Retention | `journey_step_passed` | 双人旅程单句练习首次通过 | 学习激活指标 |
| Retention | `journey_completed` | 完成一整段双人旅程（3 句） | 旅程完成率 |
| Retention | `spaced_review_completed` | 艾宾浩斯复习轮次（1/3/7 天）达标 | 长期学习留存 |
| Retention | `date_completed` | 完成专属约会双分支结局 | 中长期情感留存 |
| Retention | `push_prompt_shown` | 聊天页展示场景化提醒引导条 | 引导曝光基数 |
| Retention | `push_opt_in` | 开启远程推送订阅 | 召回通道覆盖率 |
| Retention | `push_sent` | 后台调度成功发出推送 | 召回触达量 |
| Revenue / Economy | `hearts_earned` | 心动值账本入账（幂等去重） | 经济产出监控 |
| Revenue / Economy | `outfit_unlocked` | 消耗心动值解锁付费穿搭 | 虚拟货币消耗率 |
| Revenue / Economy | `vip_paywall_viewed` | 打开 VIP 权益订阅页 | 付费墙曝光基数 |
| Revenue / Economy | `vip_plan_selected` | 选择不同套餐或计费周期 | 价格敏感度分析 |
| Revenue / Economy | `vip_trial_activated` | 激活 7 天免费试用 | 试用启动率 |
| Revenue / Economy | `vip_subscribed` | 开通正式/永久 VIP 方案 | 付费转化率与 ARPU |

## 3. 心动值经济与 VIP 权益（CNY）

### 心动值（Hearts）账本
所有发放均基于 `(user_id, reason, ref_id)` 在 SQLite `heart_ledger` 表做幂等防重：

| 行为 | 心动值变动 | 幂等键规则 |
| --- | --- | --- |
| 首次建号欢迎礼 | `+100` | `welcome` |
| 每日陪伴抉择 | `+20` | `hero_code:day` |
| 旅程单句首次通过 | `+15` | `trip:step` |
| 间隔复习按期完成 | `+15` | `trip:step:day:review_n` |
| 完成专属约会结局 | `+40` | `hero_code:scene` |
| 每日首次生成分享卡 | `+10` | `day` |
| 邀请好友双方奖励 | `+150`（双方各得） | `inviter:{invitee_id}` / `invitee:{inviter_id}` |
| 开通正式 VIP 赠礼 | `+200` | `plan_code:billing_cycle` |

### VIP 订阅方案（统一人民币）

| 方案代码 | 名称 | 价格 | 核心权益 |
| --- | --- | --- | --- |
| `first_heart` | 初见心动 | `¥59 / 月` | 无限文字聊天、每日 15 分钟通话、AI 语法纠错与记忆本扩展 |
| `deep_guard` | 深情守护（最受欢迎） | `¥129 / 月` 或 `¥1499 / 年` | 无限次视频/语音通话、多语种自由切换、全衣橱穿搭免费穿戴、超清画质与音质（新用户支持 **7 天免费试用**） |
| `eternal_vow` | 永恒之约 | `¥2999 一次性永久买断` | 终身解锁全部功能与衣橱穿搭、永久专属形象位 |

## 4. A/B 实验矩阵

分桶基于 `SHA-256(f"{exp_key}:{user_id}") % 100`，支持环境变量覆盖（`NEXIS_EXP_<KEY>=control|treatment` 或 `NEXIS_EXP_<KEY>_PCT=0..100`）：

| 实验 Key | 默认流量 | 假设 | 主指标 | 护栏指标 |
| --- | --- | --- | --- | --- |
| `quick_onboarding` | 50% | 高亮「跳过定制 · 默认开聊」能缩短到达 Aha Moment 的时间 | `first_chat_message` 激活率 | D1 陪伴完成率、定制页回访编辑率 |
| `contextual_push_nudge` | 50% | 在首段旅程或首次陪伴后展示温和的提醒引导能提升订阅率 | `push_opt_in` 开启率 | 引导条关闭率、次日退订率 |
| `date_pacing_guard` | 0%（灰度开关） | 对巴黎/海边约会增加 3 天 / 7 天陪伴门槛，可防止 Day 1 速通并抬升 7 留 | D7 留存 / `WAEC` | 约会完成率、差评/流失率 |
| `vip_value_anchor` | 50% | 在「深情守护」卡片突出年付节省额与衣橱打包价值能提高试用和订阅 | `vip_trial_activated` / `vip_subscribed` | 付费墙退出率 |

## 5. 长期双向养成与非线性事件（v0.6.0）

详见 [`docs/bidirectional-nurturing-architecture.md`](bidirectional-nurturing-architecture.md)。新增标准事件：

| 阶段 | 事件名 | 触发时机 | 关键用途 |
| --- | --- | --- | --- |
| Retention | `mutual_ritual_completed` | 完成每日双向共同约定打卡（纳入 WAEC 与留存统计） | 衡量无限周期双向养成参与度 |
| Acquisition / Referral | `community_echo_posted` | 用户显式勾选匿名分享至「同频微光广场」（服务端自动脱敏长数字） | 衡量 UGC 表达意愿 |
| Retention | `community_echo_resonated` | 对广场内某条微光点击「同频共鸣」 | 衡量轻社交联结度 |

## 6. 看板与验收方式

1. **后端接口**：
   - `GET /api/users/{user_id}/growth/config`：返回实验分桶、钱包余额、邀请概览、VIP 状态与是否游客。
   - `GET /api/users/{user_id}/growth/dashboard?days=14`：返回 `totals`、`active`（DAU / WAU / WAEC）、6 步漏斗转化率、`viral`（分享卡数 / 邀请转化 / 预估 K 因子）以及各实验分桶曝光与转化对比。**权限保护**：仅在演示模式（`NEXIS_DEMO_DASHBOARD=1` 或 `NEXIS_DEMO_OTP=1`）或携带匹配 `NEXIS_ADMIN_KEY` 的 `X-Admin-Key` 请求头时放行，其余情况返回 `403`。
2. **App 内查看**：
   - 在聊天页「聊天设置」底部入口打开「增长数据看板（演示）」。
3. **自动化回归**：
   ```sh
   python3 -m unittest discover -s backend -v
   ```
