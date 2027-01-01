# Roam Power AI Context Packer 上下文打包

**把笔记交给 ChatGPT 或 Claude，但别把秘密也交出去。折叠的保持折叠，块引用变成正文，#private 变成 [redacted]。不用 API key，不上传任何内容。**

![Roam Power AI Context Packer](https://raw.githubusercontent.com/dragonforce2010/roam-power-context-packer/main/docs/media/market.gif)

- 📋 **右键，复制，贴给任意 AI。** `((引用))` 会变成看得懂的正文。
- 🕶️ **私密的留在本地。** `#private` 块、`private/` 下的页面和 API key 都会遮住。
- 🧮 **塞得进模型。** 实时 token 计数，超出预算自动裁剪。

▶ **[在 YouTube 看演示](https://youtu.be/eQvk4QpCmp0)** · [50 秒看完 10 个 Roam Power 插件](https://youtu.be/i9vgICCSAX0)

[English](https://github.com/dragonforce2010/roam-power-context-packer/blob/main/README.md)

## 细节

- **折叠状态就是你的知识框架。** 折叠的子树显示为 `(n folded blocks)`，AI 看到的是你展开的结构。
- **引用会被解析——也会被脱敏。** `((块引用))` 与嵌入会展开；公开块引用 `#private` 块或私密页面上的块时只输出 `[redacted]`，绝不泄露原文。
- **默认保护隐私。** 带 `#private` / `#confidential` 的块、`private/` 下的页面、API 密钥、Roam 附件链接（公开下载地址）都会被遮蔽。
- **token 预算。** 实时 ≈token 计数（按 o200k 分词器校准），超预算自动裁剪并注明裁剪了什么。
- **也给 agent 用。** `get_visible_outline` 和 `pack_context` 两个 AI 工具让 MCP/CLI agent 拿到同样折叠感知、已脱敏的内容。

## 安装

1. 在 Roam 左侧栏打开 **Roam Depot**。
2. 搜索 **Roam Power AI Context Packer**，点击 **Install**。
3. 设置位于 **Settings → Roam Power AI Context Packer**。

## 使用

1. 右键块的圆点 → Extensions → **AI Context Packer: Copy as AI context**，内容已在剪贴板。
2. 或运行 **AI Context Packer: Open packer**，组合多个页面，选择 Markdown / XML（Claude）/ JSON、反向引用数量和预算，预览后复制。
3. 多选几个块，在多选菜单里选 **Copy selection as AI context**。

![Roam Power AI Context Packer](https://raw.githubusercontent.com/dragonforce2010/roam-power-context-packer/main/docs/media/hero.png)

## 命令

- AI Context Packer: Open packer
- AI Context Packer: Copy current page as AI context
- AI Context Packer: Copy selected blocks as AI context
- Block, multi-select and page-title menus

## 设置

- 脱敏标签（默认 `private, confidential`）
- 整页脱敏的命名空间（默认 `private/`）
- 脱敏 API 密钥 / 邮箱 / 电话 / 自定义正则
- 遮蔽 Roam 附件链接
- 格式、折叠块处理、最大深度、解析引用、保留 [[链接]]、附带 uid
- 含 `{{context}}` 的提示词模板
- 界面语言

## 隐私与数据

所有内容都不离开浏览器：不调用模型、不需要密钥。脱敏只作用于本插件生成的内容和它的 AI 工具——Roam 内置 MCP 工具仍能读取带标签的块；需要真正隐藏请用 Cipher Blocks。

## 已知限制

- 折叠状态以主大纲保存的状态为准；侧栏里的临时折叠 Roam 不会保存。
- token 数是估算值（误差约 ±15%）。

## 质量

使用 Roam 自带的 React 与 Blueprint（不打包 UI 框架），提供 English 与简体中文界面，适配明暗主题。禁用后它添加的一切都会被移除。经过单元测试与真实 Roam graph 中的端到端测试。

## 许可

MIT © 2026 Michael Zhang (dragonforce2010)
