# Nexis · AI 语言搭档

Expo 移动端和 Python 演示后端已连接。可体验登录、五步定制、衣橱试穿、确认穿戴、调整搭档、退出及重新登录。

## 在电脑上预览

需要 Python 3.11+、Node.js 和 npm。下载分支并解压，在项目根目录运行。

```sh
python scripts/preview.py
```

如系统使用 python3 或 Windows 的 py 命令，可替换开头的 python。首次启动会执行 npm ci 下载锁定依赖，并构建 Web 版。若已有旧版依赖，运行 `python scripts/preview.py --install` 重新安装。请确保本机的 8000 和 8081 端口空闲。

1. 看到 Open 提示后，在电脑打开 [Nexis](http://127.0.0.1:8081/)。仅在本机运行。
2. 输入虚构的 11 位测试号码，例如 10000000001，点击「获取验证码」。在启动终端找到对应尾号的六位验证码，有效期 5 分钟，同号 60 秒后可重新获取。不会发送短信。
3. 输入验证码，勾选演示说明，首次登录完成五步定制。选择衣橱服装后进入试穿详情，确认穿戴才会更换。返回可取消试穿。
4. 在同一个服务进程内用原号码再次登录，可恢复搭档和穿戴。刷新网页需要重新登录。按 Ctrl+C 停止，所有账号和历史随进程清空。

## 演示范围

本地插画根据发色、体型、形象和穿搭变化。声线仅记录偏好，衣橱不扣费。未接入真实短信、图像生成、语音或支付。聊天与通话仍为独立后端模拟接口。请勿使用真实个人信息或将演示服务暴露在公网。

[移动端开发说明](mobile/README.md) · [预览包](docs/mobile-preview-packaging.md) · [iOS 原生原型](ios/README.md)

## 验证

```sh
python -m unittest discover -s backend
cd mobile
npm ci
npm run typecheck
npm run export:web
```
