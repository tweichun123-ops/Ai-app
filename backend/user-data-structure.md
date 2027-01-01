# Nexis 首登后 AI 形象 + 性格定制 + 通讯式聊天

基于你最新页面，这版后端 demo 支持：

1. 首次登录后进入定制流程。
2. 外观定制：AI 生成 或 上传照片。
3. 性格定制：预设人格 + 自定义补充提示词。
4. 开始聊天时返回“通讯样式 UI 数据”，且对方头像使用“已定制形象”。
5. AI 接口先写死（mock），后续可替换真实 API。

## 1) 外观定制字段映射

- `上传照片` 卡片 → `mode=upload_photo` + `photoUrl`
- `AI 生成` 卡片 → `mode=ai_generate`
- `风格关键词` 标签 → `styleKeywords`
- `补充描述` 文本框 → `customPrompt`

### 接口

`POST /api/users/{user_id}/appearance-customization`

请求（AI 生成）：

```json
{
  "mode": "ai_generate",
  "avatarName": "常青藤学长",
  "styleKeywords": ["阳光帅气", "精英西装"],
  "customPrompt": "深邃眼眸，干净背景"
}
```

请求（上传照片）：

```json
{
  "mode": "upload_photo",
  "avatarName": "常青藤学长",
  "styleKeywords": ["高冷禁欲"],
  "customPrompt": "保留五官特征",
  "photoUrl": "https://cdn.example.com/uploads/user-face-001.jpg"
}
```

## 2) 性格定制字段映射

- 性格卡片（温柔男友/高冷学长/奶狗型/...）→ `presetCode`
- 补充描述 → `customPrompt`

### 接口

`POST /api/users/{user_id}/personality-customization`

```json
{
  "presetCode": "puppy_boy",
  "customPrompt": "多一点撒娇，喜欢叫姐姐"
}
```

## 3) 最终确认定制

`POST /api/users/{user_id}/companion-customization`

```json
{
  "language": "ja-JP",
  "avatarCode": "ivy_senior",
  "personalityTags": ["gentle_kind", "intellectual"]
}
```

该接口会把语言/形象标签定稿，并设置 `onboarding_completed=true`。

## 4) 聊天与共同回忆

所有用户接口由 Bearer 令牌鉴权。先 POST `/api/users/{user_id}/chat/start`，用返回的 sessionId 发送后续请求。GET `/api/users/{user_id}/chat/session` 可恢复聊天内容、偏好、记忆本、亲密度、问候与时间线。完整写入接口见[移动端说明](../mobile/README.md)。

## 5) 回复和形象

聊天与通话的最终转写共用 chat.py 和 coach.py。默认使用本地规则，也可使用本机 Qwen 或主动启用配置好的兼容模型。移动端通过模板编号显示随包立绘，衣橱与通话、聊天共用随包的服装图层和角色定位数据。

## 6) 运行

在仓库根目录执行 `python scripts/preview.py --local-ai`。仅需规则回复时去掉 --local-ai。登录使用终端验证码，详见[预览指南](../README.md)。

## 7) APP 主页面 Tab 与 VIP（人民币）

### 主页面 Tab

`GET /api/app/main-tabs`

返回固定 4 个主 Tab：

- 聊天（chat）
- 衣橱（closet）
- 回忆（memories）
- 我的（me）

并给出 VIP 建议入口：`我的 -> VIP`。

### VIP 方案（我的-VIP）

`GET /api/users/{user_id}/vip/plans`

本接口已将价格符号统一改为 **人民币符号 `¥`**（不再使用 `$`）。

示例字段：

```json
{
  "currency": {
    "symbol": "¥",
    "code": "CNY",
    "displayName": "人民币"
  },
  "plans": [
    {
      "name": "初见心动",
      "price": {"symbol": "¥", "value": "59", "period": "/月"}
    }
  ]
}
```


## 8) 衣橱详情页与上身预览（基于已创建形象）

针对你给的衣橱详情页，后端新增以下接口：

### 获取衣橱列表

`GET /api/users/{user_id}/closet/items?tab=all`

- 支持 tab：`all`、`free`、`weekly_new`、`rare`
- 返回每个服装的 `isWearing` 状态（是否已穿戴）

### 选择服装生成上身预览

`POST /api/users/{user_id}/closet/try-on`

```json
{
  "itemCode": "suit_midnight_date"
}
```

试穿返回 avatarCode、itemCode、itemName、renderEngine 和 createdAt，客户端用 nexis-layers-v1 组合本地素材。旧版模拟的 previewImageUrl、basePersonaImageUrl、clothAssetUrl 与服装列表的 assetUrl 已移除。试穿不更改当前穿搭。

### 获取最近一次试穿预览

`GET /api/users/{user_id}/closet/preview`

### 确认穿戴

`POST /api/users/{user_id}/closet/wear`

```json
{
  "itemCode": "suit_midnight_date"
}
```

用于将该服装标记为当前穿戴，衣橱列表会同步显示 `isWearing=true`。显式传入 `{"itemCode":null}` 恢复初始造型并清除预览。省略字段仍会报错。


## 9) 设备语音通话

接口前缀为 `/api/users/{user_id}/call/`，需登录。每个账号保留最近一次通话的内存状态，只有发起通话的登录会话可以继续或读取。新通话替换旧通话，清空聊天会使通话失效。服务端不接收音频文件。

| 方法 | 路径末段 | 行为 |
| --- | --- | --- |
| POST | start | 传入聊天的 sessionId，返回通话专用的 sessionId 和 startedAt |
| POST | stream-turn | 传入通话 sessionId、clientId、transcript、isFinal 和 useModel，按轮返回完整回复 |
| GET | session | 读取通话的 turns、vocabTimeline 及状态 |
| GET | vocab-summary | 按内置词表对本次通话中出现的词汇去重 |
| POST | end | 传入通话 sessionId。至少有一轮完成时添加时长及轮次摘要，重复结束不会重复记录 |

示例请求体用于 stream-turn。clientId 每轮唯一，重试时保持不变，最长 48 位，限英文字母、数字、下划线和连字符。

```json
{
  "sessionId": "call_example",
  "clientId": "turn_1",
  "transcript": "I go to school yesterday.",
  "isFinal": true,
  "useModel": false
}
```

移动端仅提交最终转写。isFinal 为 false 时仅确认收到，不写入历史、不计分、不调用模型。最终结果在 data.turn 中返回 userTranscript、assistantReply、translation、correction、mood 和 engine。新轮次和同编号重试均返回 data.newVocab，与 data.turn.words 一致。过期通话或同一轮次编号对应不同文本会返回 409。

### 生词本与自动释义

聊天消息的 `words` 优先展示本轮复用词、到期词和本句释义。每项包含 key、term、lang、type、meaning。通话词条还带原消息 messageId。聊天响应的 `vocabulary` 包含已收录键 saved 和到期数 due。向 chat/preferences 提交布尔值 autoWords 可调整默认展开方式。

`POST /api/users/{user_id}/chat/vocabulary` 要求账号登录令牌与当前**聊天** sessionId（通话时也使用聊天 ID）。请求字段如下。

| op | 附加字段 | 行为 |
| --- | --- | --- |
| list | 无 | 读取全部词条和本地日期 |
| save | key、messageId | 服务端从当前账号原消息核对词条，重复保存不重置进度 |
| custom | lang、term、meaning | 手动添加 en、ja、ko 词条，词语最多 60 字，释义最多 120 字 |
| review | key、known | true 顺延到期日，false 重置间隔并排到队尾。未到期时不变 |
| remove | key | 删除词条及原句和进度 |

save 只返回 saved、due。其余操作另返回 today、items，修改后还可返回按消息编号索引的 hints 以刷新历史词卡。每个词条包含 example、stage 和 next。生词本保存在 accounts.chat 的 wordbook 字段，旧账号默认空。只有主动收录才会保存到生词本，生词本中的原句、释义和复习进度不作为模型提示。原有聊天历史和用户显式保存的记忆仍按原规则处理。

词条可带 origin（context 表示语境规则，ai 表示经原句匹配的模型释义，book 表示此前保存的释义）和 due。内置本地模型只对有候选义的词做单项选择，最多多一次本地请求，超时 3 秒。外部模型可在一次对话响应内附加 glosses，每项包含 source（user 或 reply）、term、meaning。只持久化通过检查的词条到对应消息。chat/preferences 的布尔字段 reuseWords 独立于自动释义，默认开启。模型仅可收到当前语种的一个到期内置词作为复用建议，手动词条和词表外表达不参与主动提示。只有回复实际命中时记录 practiceKey 和该词的 lastUsed。

## 10) 远程推送订阅

GET 和 POST `/api/users/{user_id}/push` 均要求对应账号的 Bearer 令牌。GET 仅返回 available、hour，不返回设备令牌。POST 传 token、hour 和 offsetMinutes 注册或更新一个 Expo 设备。hour 只允许 8、13、20，时区偏移以分钟表示，东八区传 480。传 `{"hour":null}` 可退订，即使后台发送功能已关闭也可操作。

本机通知和网页通知在客户端调度。远程订阅由后端单独保存。每分钟检查，选定小时的前 15 分钟内最多尝试发送一次。若近 30 分钟有聊天则跳过当天邀约。网络超时不盲目重发。收到 DeviceNotRegistered 会删除对应订阅。切换时区后需更新远程推送时间。
