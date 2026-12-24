# 移动端预览包

在项目根目录运行 `bash scripts/package_mobile_preview.sh`，生成 `artifacts/mobile-preview-package.zip`。脚本需要 Python 3，按文件清单打包 Expo 源码、依赖锁文件、Python 演示后端、聊天及记忆模块、测试、模型启动脚本和预览指南。构建产物、node_modules 和本地环境配置不打包。

解压后进入 mobile-preview-package 目录，运行 `python scripts/preview.py --local-ai`，或省略 --local-ai 使用离线练习。首次安装依赖需要联网，详情见包内 PREVIEW_GUIDE.md。
