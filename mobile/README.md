# Nexis Mobile

Expo SDK 51 + TypeScript。推荐在根目录运行 `python scripts/preview.py`，详见[预览指南](../README.md)。

## 独立开发

在根目录启用演示验证码并启动后端，默认只监听本机。未设置 NEXIS_DEMO_OTP=1 时获取验证码返回 503，验证码不会通过 API 返回。

```sh
NEXIS_DEMO_OTP=1 python backend/demo_server.py
```

PowerShell 可先执行 `$env:NEXIS_DEMO_OTP="1"`，再执行 `python backend/demo_server.py`。另开终端运行以下命令。

```sh
cd mobile
npm ci
npm run web -- --port 8081
```

Web 和 iOS 模拟器默认连接 http://127.0.0.1:8000，Android 官方模拟器默认连接 http://10.0.2.2:8000。用 EXPO_PUBLIC_API_URL 指定后端根地址，不含 /api。NEXIS_WEB_ORIGINS 是后端允许的浏览器来源列表，英文逗号分隔，默认仅允许 localhost 和 127.0.0.1 的 http 8081 端口。原生客户端需要与 SDK 51 兼容的运行环境。

## 语音开发与验收

Web 使用浏览器 SpeechRecognition 或 webkitSpeechRecognition 和 speechSynthesis。先用本机预览验证，再试有麦克风的设备。系统服务可能需要联网，部分浏览器会限制自动朗读或重新开始收音。

iOS 和 Android 通过 expo-speech-recognition 调系统识别，通过 expo-speech 朗读。Expo Go 缺少该识别模块。安装依赖后，在 mobile 目录使用配置好 Xcode 的 Mac 运行 `npx expo run:ios --device`，或在配置好 Android SDK 的电脑运行 `npx expo run:android --device`。权限描述和插件在 app.json 中，改动后需重建。示例应用 ID 为 com.nexis.languagecompanion，发布前应按实际签名配置调整。

真机连接自有测试服务时，将 EXPO_PUBLIC_API_URL 设为设备能访问的后端地址，建议使用可信 HTTPS。独立后端可通过 NEXIS_HOST 指定受信任的局域网监听地址，禁止将演示验证码服务开放至公网。电脑一键预览固定在回环地址。Android USB 调试也可使用 `adb reverse tcp:8000 tcp:8000` 并设置 EXPO_PUBLIC_API_URL=http://127.0.0.1:8000。

验收时检查拒绝授权后打字、临时字幕不入库、最后一句只发一次、朗读期间停止收音、打断和重听、切后台后手动恢复、挂断后聊天同步及时间线只增加一条摘要。通话采用逐轮请求，模型推理期间可以挂断，本机立即停止收音，已经提交的句子仍可能写入聊天。

## 动态角色与通知验收

Character 按 418 × 627 的人像坐标和 627 × 627 的服装坐标绘制。新增模板时需补充眼睛、嘴角、下巴轮廓和颈部中心。换装后检查聊天头像、大图、语音通话、重新登录和恢复初始造型。在通话中测试设备朗读的开始、词边界、重听和打断，口型依靠文本近似估算，没有录音分析。确认系统减少动态效果和切后台时动画停止。

更新依赖后请重新构建手机应用。测试通知授权拒绝、测试通知、修改时段、取消和退出。手机本地提醒由系统每天重复调度。网页端使用 Notification API 和 localStorage，每 30 秒检查一次，需在目标小时的前 15 分钟内保持网页运行。网页没有注册后台 Web Push 服务。

可选的 Expo 远程推送需要同时完成以下配置。

1. 为自有应用 ID 配置 iOS APNs 或 Android FCM 凭据。在构建环境提供 EXPO_PUBLIC_EAS_PROJECT_ID，使用具备远程推送能力的原生构建。参见 [Expo 配置指南](https://docs.expo.dev/push-notifications/push-notifications-setup/)。
2. 仅在可信测试服务设置 NEXIS_EXPO_PUSH=1。若启用了 Expo 推送访问控制，在服务端设置 EXPO_ACCESS_TOKEN。不要将服务端密钥放入移动端、源码或日志。生产环境应替换演示登录并使用 HTTPS。
3. 在「聊天设置 → 主动消息」选择时间并点「改用远程推送」。本机定时任务会取消，账号只保留一个远程设备。时间以订阅时的时区偏移为准，跨时区后重新保存。客户端的「测试通知」仅测试本机展示。远程验收需在目标时段前至少 30 分钟停止聊天，保持后端运行，在真机上核对系统通知及点击返回聊天。
4. 后台任务按设备时间在选定小时的前 15 分钟内检查并去重。发送后约 15 分钟查询 [Expo 回执](https://docs.expo.dev/push-notifications/sending-notifications/)。服务受理不保证设备实际显示。远程推送需要平台配置和真机测试，默认预览不会连接 Expo 发送通知。

## 接口行为

- 登录和验证码使用 /api/auth。Web 使用本地存储，原生端使用 Expo SecureStore，升级旧版开发客户端需重新构建。访问令牌有效期为 24 小时，客户端在 30 天续期窗口内通过 /api/auth/refresh 自动轮换令牌。用户接口随请求发送 Bearer token，会话失效时回登录页，退出时撤销会话。
- companion-customization 一次提交 language、avatarCode、personalityTags 和可选 preferences。偏好包含 hairColor、bodyType、四个 0–100 的整数、voice 及最长 24 字的 nickname。
- closet/items 读取穿戴状态，closet/try-on 仅预览，closet/wear 才保存。以 itemCode 选择随包材质并裁切到角色肩颈。穿戴接口显式传 itemCode 为 null 以恢复原图。

## 聊天、记忆和亲密度

根目录的 `python scripts/preview.py --local-ai` 会使用本地 Qwen3-0.6B Q4_K_M 和 llama.cpp b11541。首次运行通过 npm 安装 tripilot-model-qwen@0.1.0-alpha.1，禁用安装脚本，校验模型和当前平台运行包的 SHA-256 后再启动。权重、运行文件及其许可和来源清单保留在本机缓存，仓库不分发模型。实测平台为 Linux x64。

也可以在后端设置以下环境变量，运行不带 `--local-ai` 的预览，并点搭档名字，在设置里主动启用模型。默认仍为离线练习。只有受信任的模型服务才能接收这些聊天内容。开启前检查界面显示的目标主机，服务商可能产生费用或留存数据。

| 后端变量 | 用途 |
| --- | --- |
| NEXIS_CHAT_URL | 兼容 Chat Completions 的完整 HTTPS 地址，包括 /v1/chat/completions。本机回环地址允许 HTTP |
| NEXIS_CHAT_MODEL | 模型标识，需要支持 JSON 对象输出 |
| NEXIS_CHAT_KEY | 可选 Bearer 密钥，只在后端环境设置，不要使用 EXPO_PUBLIC_ 前缀 |
| NEXIS_DB | 可选 SQLite 文件位置，须位于 Web 静态目录之外 |

外部模型应返回 reply、translation 和 correction。无修改时 correction 为 null，有修改时提供 corrected 和 reason。服务失败或响应格式不符合要求时会退回本地规则。聊天服务为单进程串行演示，模型生成期间其他请求可能需要等待。

所有聊天接口均位于 `/api/users/{user_id}/chat/` 下，要求当前用户的 Bearer 令牌。

| 方法 | 路径末段 | 行为 |
| --- | --- | --- |
| POST | start | 恢复当前会话，offsetMinutes 传设备相对 UTC 的分钟数，决定每日问候时间 |
| GET | session | 读取当前会话 |
| POST | journey | 带 sessionId 获取 trips 和 growth。另传 trip、从 0 开始的 step 及 1 至 240 字的 text 可练习，返回 exercise.matched 和可选 fix |
| POST | messages | 发送 text，最多 1000 字。clientId 用于最近 40 轮内重试去重，useModel 指定是否调用模型 |
| POST | remember | 保存最多 160 字的 text，传 memoryId 时编辑 |
| POST | forget | 删除指定 memoryId |
| POST | clear | 清空对话并切换 sessionId，保留记忆、共同回忆和分数 |
| POST | preferences | mood 和 greetings 为可选布尔值，关闭心情提示将清除原有标记 |
| POST | mood | messageId 指定用户消息，mood 为 happy、tired、anxious、sad、angry 或 null |
| POST | dismiss | 收起当天问候 |
| POST | pin 或 unpin | 通过用户消息的 messageId 收藏或移除一组问答 |

写入时附上当前 sessionId 可防止已清空会话中的迟到请求写入新会话。全部分数由服务端计算。按北京时间自然日对内容去标点、去空格、忽略大小写后去重，至少两个有效字符得 2 分，包含两个连续英文字母再加 1 分，每日最多 30 分。累计 10、30、80、180 分时依次解锁新话题。


聊天返回 prefs、welcome 和按时间倒序的 timeline。通话复用同一份会话、记忆、心情、纠错、亲密度与模型选项。通话接口详见[后端说明](../backend/user-data-structure.md)第 9 节。

## 旅程与角色状态

在 POST `chat/journey` 的请求体中带上当前 sessionId。growth 返回 day、hero、rows、dates、scene 和共同成长阶段。学习练习仍使用 trip、step 和 text，exercise.first 表示首次通过，exercise.reviewed 表示本次计入复习。系统语音先转成可编辑的文字。聊天和会话的响应也带 scene。

额外操作带上 hero 字段，值为 growth.hero.code，防止角色切换后写错进度。

| action | 其他入参 | 行为 |
| --- | --- | --- |
| accompany | day 取 growth.day，option 为 0、1 或 2 | 当前角色每日一次，同一选择重发不重复计分 |
| choose | scene 为 tokyo、paris 或 coast，stage 和 option 从 0 开始 | 第 2 次选择还要带上 path，即第一次选中的序号。冲突或跳步返回 400，重新加载再继续 |
| theme | scene 为已解锁场景 ID 或 null | 切换背景或恢复默认 |
| letter | day 取 growth.day，index 为 0 至 29，option 为 0 或 1 | 必须带当前 sessionId 和 hero。同一回信当天可安全重试，拒绝跳章、修改选择或使用过期日期 |
| career | stage 是当前章节索引 0 至 3，option 为 0 或 1 | 校验成长值与章节顺序。同一选择可重试，已选分支不能覆盖 |
| accept | 无额外字段 | 仅 relationship.pending 为真时可首次确认。重复提交保留首次时间 |
| favorite | card 取 cards 中已解锁的 id，enabled 为布尔值 | 设置或取消星标，不改变解锁状态 |

练习状态保存在账号的 practice 中。heroes 按 avatar_code 保存陪伴天数、最近一天的选择、特质累计、手记解锁时间、约会分支和场景。新版本读取旧进度时无须清库。模拟 30 天陪伴、重复提交和跨角色切换的测试在 backend/test_demo.py。

growth.career 返回职业项目、技能和当前可选事件。growth.relationship 返回该男主的关系点数、各阶段门槛和告白状态，聊天响应的 relationship 与此相同。growth.cards 由服务端根据已保存的职业选择、关系、手记和约会计算，未解锁卡不下发剧情正文。heroes 下新增 career、accepted 和 stars，旧记录无需清库。关系确认、职业选择和星标操作均需发送当前 hero 和 sessionId。


## 生活日程与来信

chat/start 的 welcome.share 可能为空，存在时包含 title、text 和可选值 number。读取 chat/journey 时，growth.life 包含当天四段 schedule、completed、total、已回复及当前可读的 pages、三条 secrets 和 ending。回信后本地按完整响应刷新。隐藏事件和终章分别使用 secret 和 serial 时间线类型。

状态按账号和 avatar_code 存储。日程、来信和隐藏故事由服务端预设内容与已保存选择生成，不需要额外定时进程或 AI 服务。跨日以服务端时钟和设备最近上报的 offsetMinutes 为准。远程提醒仍需配置 Expo，锁屏仅提示公开篇名，不包含昵称、回信和记忆。离线问答支持常用的日程问法，自由追问可使用已配置的模型。
