# Hangjian · 双语阅读 1.7.0 的第三方说明

Hangjian 是独立开发的 Chrome 扩展。下列名称仅用于说明参考来源、兼容性和运行环境，不表示相关厂商或项目参与开发或认可本产品。

## 双语排版与兼容性

开发时观察了页问（Tabbit）在 Anthropic 官网上呈现双语内容的方式，包括长段落另起一行、短标签行内显示、中文字体回退和换行处理。感谢页问及陪读蛙（Read Frog）项目。页问的[历史公开分支](https://github.com/Tabbit-Browser/read-frog)源自[陪读蛙](https://github.com/mengxi-ream/read-frog)。公开分支不能代表当前浏览器的全部实现。

- Hangjian 沿用了观察到的前四个中文候选字体的顺序，即苹方、微软雅黑、思源黑体和 Noto Sans SC，后接系统默认字体。仅使用已安装字体，未随包提供字体文件。可对照[历史分支的字体和换行样式](https://github.com/Tabbit-Browser/read-frog/blob/1a81dfec8a840eeb3c52a302b2c2b3dd6e6bac6b/src/entrypoints/host.content/style.css)。
- Hangjian 识别[页问的两个网页标记](https://github.com/Tabbit-Browser/read-frog/blob/1a81dfec8a840eeb3c52a302b2c2b3dd6e6bac6b/src/utils/constants/dom-labels.ts) `data-tab-translation-translation-mode` 和 `tab-translation-translated-content-wrapper`，以及[沉浸式翻译](https://github.com/immersive-translate/immersive-translate)的 `immersive-translate-target-wrapper`，用来跳过已有译文，避免重复翻译。
- Anthropic 官网用于兼容性测试。部分短标签、产品名和版本格式用于翻译及名称保留规则。产品名称和商标归各自权利人所有。

术语表、增量翻译和字幕文稿的交互参考了[页问公开更新日志](https://www.tabbit.com/docs/zh-CN/whats-new)中的功能描述。视频功能参考了用户提供的页问设置截图、[沉浸式翻译使用说明](https://immersivetranslate.com/zh-Hans/docs/usage/)和 [Trancy 的产品介绍](https://www.trancy.org/)中有关视频双语字幕和回读的交互思路。字幕绘制、播放器适配、翻译调度与预览插图由 Hangjian 独立实现。YouTube 播放器的元素名称只用于兼容，分发包不含视频、字幕或站点脚本。

本版本的分发包未包含上述翻译产品的软件包。根据本项目开发记录和对公开文件的比对，未发现移植其翻译实现的证据。

## 设置界面

1.5.0 的设置界面采用 Hangjian 自己的四页导航、海岸灯塔插画、阅读示例和可撤销的字幕风格预设。海岸插画以 SVG 编写，原稿见本目录的 coast.svg。未将参考截图、第三方界面代码、产品图标或其样式表放入设置页。早期功能参考及兼容性说明仍保留在上文。

### 1.6.0 视频兼容性

X（Twitter）和 YouTube 是对应平台的名称。行间独立实现了播放器识别、字幕清理和双语显示。X 的逐词计时格式参考了公开的 WebVTT 样例，测试使用自拟台词。听译调用 Apple Speech 或 Chrome 提供的本机接口，未内置或分发语音模型。

### 1.5.0 交互参考

本版参考了[页问的网页翻译入口](https://www.tabbit.com/blog/2026-03-23-d11d0c0742)、[沉浸式翻译的按需翻译交互](https://immersivetranslate.com/zh-Hans/docs/usage/)和 [DeepL 的浏览器划词操作](https://support.deepl.com/hc/en-us/articles/4407580229522-Translate-with-the-browser-extensions)。新功能独立编写，未引入这些产品的源代码、图标或截图。

## 运行环境与开发工具

- 本地翻译使用 Chrome 内置的 Translator 接口。手动精译通过本机连接程序调用用户已安装的 Codex CLI。安装及连接程序使用 Node.js 内置模块。可选的本机模型通过 [Ollama 本地接口](https://docs.ollama.com/api/chat) 或 [LM Studio 本地接口](https://lmstudio.ai/docs/developer/rest/list) 连接。分发包不含 Chrome、语言包、Node.js、Codex CLI、Ollama、LM Studio 或任何模型权重。
- 网页测试使用 [linkedom](https://github.com/WebReflection/linkedom) 0.18.12（ISC）。扩展图标由项目自绘的 SVG 通过 [sharp](https://github.com/lovell/sharp)（Apache-2.0）生成。两项工具均未打包进扩展或源码压缩包。
- 构建和检查使用 esbuild、ESLint、globals、Prettier。浏览器测试使用 playwright-core 和本机 Chrome。开发工具的版本由 package-lock.json 锁定，安装包不含 node_modules。

Copyright © 2026 trealkk。Hangjian 的原创代码和随附原创素材以 GNU GPL 第 3 版发布（GPL-3.0-only），详见 [LICENSE](https://github.com/trealkk/hangjian/blob/main/LICENSE)。引用的第三方项目、服务、商标和工具各自适用其原有条款。
