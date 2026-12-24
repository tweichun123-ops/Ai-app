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

## 接口行为

- 登录和验证码使用 /api/auth。会话仅保存在内存。用户接口随请求发送 Bearer token，会话失效时回登录页，退出时撤销会话。
- companion-customization 一次提交 language、avatarCode、personalityTags 和可选 preferences。偏好包含 hairColor、bodyType、四个 0–100 的整数、voice 及最长 24 字的 nickname。
- closet/items 读取穿戴状态，closet/try-on 仅预览，closet/wear 才保存。预览以接口返回的 itemCode 选择本地 SVG 图层，无外部图片请求。
