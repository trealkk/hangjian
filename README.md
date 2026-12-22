# Hangjian · 双语阅读

Bilingual reading for Chrome · English and Japanese to Simplified Chinese

**在网页和视频里对照阅读英文、日文与简体中文。** 长段落上下排列，导航和按钮尽量在行内显示。翻译视频已有的字幕，保留原声。

[下载 macOS 安装包](https://github.com/trealkk/hangjian/releases/latest/download/Hangjian-Chrome-macOS.zip) · [从源码构建](#从源码构建) · [隐私说明](PRIVACY.md) · [GPL-3.0-only](LICENSE)

![视频字幕预览和样式设置](docs/subtitles.png)

## 快速安装

Hangjian 是「行间」的拼音。原有用户可以直接升级，扩展 ID 和设置保持不变。

需要桌面版 Chrome 138 或更高版本。本机连接程序适用于 macOS，建议使用 Node.js 24。Hangjian 以开发者模式加载，不需要在扩展中填写 API 密钥。

1. 在 [Releases](https://github.com/trealkk/hangjian/releases) 下载 `Hangjian-Chrome-macOS.zip` 并解压。GitHub 自动生成的 Source code 压缩包需要先构建。
2. **只用 Chrome 翻译**时，保留解压后的文件夹，直接加载其中的 `dist/extension`。首次使用请到设置的「本机模型」检查英中、日中语言包，并把「视频字幕 → 手动翻译引擎」切到「仅 Chrome 本地」。
3. **需要 Codex 或 Ollama** 时，在解压目录执行 `node install.cjs`，加载 `~/Library/Application Support/HangjianReader/extension`。选择一种安装方式即可。Codex 需要兼容的 ChatGPT macOS 客户端和已登录的 Codex，Ollama 需要本机运行的服务及已安装的模型。
4. 在 Chrome 地址栏输入 `chrome://extensions`，开启「开发者模式」，点「加载已解压的扩展程序」，选择上面的对应目录。在工具栏固定 Hangjian，打开普通网页试用。

> 网页默认使用 Chrome 本机翻译。视频默认手动启动 Chrome + Codex 混合模式，字幕文字会尝试发给 OpenAI 并使用 Codex 额度。需要仅本机处理时，先选「仅 Chrome 本地」或在弹窗点「本次只用 Chrome 翻译」。自动翻译不会调用 Codex。

## 开始阅读

在 Chrome 里打开英文或日文网页，点工具栏绿色的「Hangjian」图标，点「开启网页双语」。在同一位置点「还原网页原文」即可移除译文。快捷键 **⌥ ⇧ Y** 可直接切换。扩展更新前已打开的网页如仍保留旧的译文，请在方便时刷新一次。

## 偏好设置

从弹窗打开设置，顶部可在「视频字幕」「网页阅读」「本机模型」之间切换。修改会自动保存到这台设备。

- 视频页提供清晰、轻盈、暖调三种预设。点预览右上角放大，按 Esc 退出。点击色块可改颜色，拖动滑块调整字号、背景和位置。套用预设或恢复默认样式后可撤销上一次操作。样式不会改变翻译引擎。
- 网页阅读页可用同一篇短文对比双语、仅中文和不同译文排版。字幕选择「跟随网页」时会沿用这里的显示方式。
- 本机模型页可检查语言包，检测 Ollama 已安装的模型并试译。选好模型后，回到网页或视频页单独指定引擎。

![网页双语阅读排版预览](docs/reading.png)

## 视频怎么用

1. 在 Chrome 打开 YouTube 网页版普通播放页。点工具栏「Hangjian」→「开启字幕翻译」。打开 Hangjian 弹窗也会在本页的 CC 旁加上「译」。其他网站从弹窗启动，需播放器提供浏览器可读的字幕轨道。
2. 播放器需要英文或日文字幕。Hangjian 会尝试开启 YouTube CC。如已是中文字幕，可点提示里的「选择原文字幕」，再在 YouTube 菜单选英语或日语。如果菜单没有打开，请手动点播放器设置 → 字幕。选择的语言可能会被 YouTube 记住。
3. 默认手动开启时，Chrome 先在本机显示中文，Codex 同时使用已登录账号分批精译当前视频。字幕文字会发送给 OpenAI，使用 Codex 额度。不会上传音频或画面。没有可用字幕时，不会自动转录声音。隐私视频请先在 Hangjian 设置中切换为「仅 Chrome 本地」。
4. 弹窗里可以切换「仅看中文 / 显示双语」、展开最近三条已播放的精译，也可以点「仅用本地」停止新请求。再次点「译」或「关闭字幕翻译」会恢复播放器的字幕显示。换片时停止原视频精译。已发出的数据无法撤回。
5. 希望每次打开视频都有「译」，可点弹窗「常驻『译』」，或在设置中允许 www.youtube.com 的单站访问。该选项与网页正文翻译相互独立。另有「播放时自动翻译」开关，默认关闭。自动开启只使用本机引擎，使用混合模式时只运行 Chrome，需在弹窗手动开启 Codex。

**滚动字幕**　YouTube 按词更新时，Hangjian 优先用时间轴匹配完整一句，原文和译文一起换。读不到时间轴时，Hangjian 合并滚动内容，等到换行或短暂停顿再翻译，可能稍慢。短暂空档会保留上一对字幕，拖动进度条、关闭 CC 或进入广告时立即清除。播放中已经读到的译文保持不变，晚到的精译可在暂停、回看或重播时看到。

**观看与等待**　弹窗可选「本次只用 Chrome 翻译」，保留默认引擎设置，不启用本视频的云端翻译。能读到时间轴时，Chrome 最多预译接下来 10 秒内的 3 条字幕，Codex 按播放位置向后取最多 65 秒、24 条字幕，每轮最多发起 12 批。达到上限后可在弹窗继续。仅能读取当前屏幕字幕时，精译可能落后于播放，延迟的结果保留在本次回看记录或重播时显示。缺少语言包时会保留原字幕，Codex 失败时尽量继续本地翻译。

**显示偏好**　点「Hangjian」→「设置」。网页和字幕都可以配置双语或仅中文，字幕默认跟随网页。网页仅中文只隐藏简单文本块中的原文，含按钮、链接等混合结构的内容保留双语。字幕支持分别设置字号、颜色、行序、背景色、不透明度和距底部位置。预览与播放器使用同一套显示逻辑，字号按画面宽度缩放。「恢复默认样式」不会清空模型或站点偏好。

**适用范围**　优先支持 www.youtube.com/watch 播放页。YouTube 根据播放器显示的 CC 和当前视频已经请求过的同源字幕文件取得可用内容，字幕文件不可用时仍尝试读取屏幕上的 CC 文本。普通网站读取顶层 HTML5 视频的 TextTrack。自绘字幕、画面里压制的字幕、跨域嵌入视频、Shorts、画中画、播放器原生全屏、直播和个别网站的动态布局可能无法识别或对齐。视频语种依据字幕文字估算，自动生成的字幕可能存在重复、缺字或分句错误。

## 阅读和排版

- **原样**沿用原网页字号和颜色。**柔和**略微缩小并淡化中文。**紧凑**压缩字号和段间距。偏好会自动保存，切换不需要重新翻译。
- 优先翻译阅读位置附近的文字。正文和较长标题下方显示中文，短链接和按钮在行内追加译文。在部分限制行数的布局上，译文单独显示在下方，长简介可展开和收起。
- 导航栏、展开的菜单、标签页、侧栏、面包屑、分页和页脚中的短标签，优先在原文旁显示中文。常用词直接查本地词表，其他标签由已安装的 Chrome 语言包翻译。菜单打开或内容更新时，会补译新出现的条目。界面标签单独处理，不计入正文段数，也不随正文发送给 Codex。
- 窄屏会优先收紧导航按钮的留白。如果仍然放不下，或是搜索、展开菜单等纯图标按钮，可将鼠标停在按钮上查看双语提示。还原原文时会一并移除提示并恢复原有间距。
- 在 Anthropic 官网，发布标题保留 Claude Sonnet、Opus、Fable 等产品名和版本号。部分菜单的新闻卡片会单独翻译标题，保留日期格式。
- 同一排图文卡片中，如果分类译文导致图片错位，Hangjian 会把该排的分类译文统一放在英文下方，对齐图片上沿。窗口宽度变化时会重新排版。
- 已通过「此站自动翻译」授权的站点，重新打开页面时仅运行本地翻译。Chrome 已将页面整体译成中文时，请先在地址栏的翻译菜单切回原文。
- 手动切换到 Codex 后，已有本地译文保留至新译文返回。关闭面板不影响进度。点「取消精译」可回到本地阅读，点「还原网页原文」会移除译文。精译受网络和账号额度影响。首次从纯原文直接启动精译，需要等结果返回。

## 翻译引擎与权限

- **Chrome 本地翻译**使用浏览器自带的英中或日中语言包。初次可能需要联网下载，部分网页会要求在页面右下角再次点「启用本地翻译」。向下滚动时会继续翻译，支持动态加载的正文。
- **Codex 精译**需要你手动触发，网页精译只发送本次页面快照的待译段落，视频精译只提交本次视频待译字幕。通过 Chrome Native Messaging 启动本机 Codex CLI，使用它已有的登录和额度，与当前 ChatGPT 对话互相独立。没有单独在扩展内保存密钥。Codex 的登录、服务可用性、计费和数据处理取决于你使用的账户。点击时正文会提交给 OpenAI，避免在敏感网页使用精译。单次最多三批，每批最多 36 段、9800 个字符，长文可点「继续 Codex 精译」。还原操作会停止后续请求，无法撤回已经发出的内容。
- 点「此站自动翻译」并允许当前 HTTPS 站点的访问权限，后续打开该站点时会自动使用本地引擎。关闭开关后扩展会注销对应脚本。只有该站点没有其他已开启的功能时才会移除站点权限，刷新后完全生效。自动翻译不会调用 Codex。
- Chrome 如果已整页替换为中文，请先在地址栏的翻译图标里选「英语」。对已开启自动双语的站点，Hangjian 会在新页面中加入禁止整页机翻的网页标记，以减少冲突。不会改动 Chrome 的全局翻译偏好。

## 关联本机应用

| 选择 | 设置方法 | 处理位置 |
| --- | --- | --- |
| [Chrome Translator](https://developer.chrome.com/docs/ai/translator-api) | 「设置 → 本机模型」检查英文、日文语言包，按需点下载。无需自行安装通用大模型。 | 浏览器本机 |
| [Ollama](https://docs.ollama.com/api/chat) | 打开 Ollama。点「检测模型」→ 选择模型 →「试译一句」。试译成功后在「网页阅读」或「视频字幕」里选择 Ollama。服务必须保持运行。 | 本机 127.0.0.1 的 11434 端口 |
| [千问 Qwen3](https://ollama.com/library/qwen3) | 通过 Ollama 安装本地版本，如 qwen3:4b，再按上一行设置。扩展不会自动下载。 | 已安装本地模型 |
| [Gemini API](https://ai.google.dev/gemini-api/docs/quickstart) | 独立的云端开发者接口，需要单独认证。Hangjian 尚未接入，不读取 Gemini 应用登录。 | 云端 |
| [Chrome Prompt API](https://developer.chrome.com/docs/ai/prompt-api) | 端侧生成模型的另一条路径，需另行验证设备、模型及目标语言支持。本版未启用。 | 浏览器本机 |

Hangjian 只连接本机固定地址，使用本机已安装模型的清单，不提供任意地址转发。Chrome 本地翻译不等同于 Gemini 客户端。网页正文和字幕可分别选择本机引擎，网页的短界面标签仍使用本地词表或 Chrome。模型选择和偏好保存在 Chrome 本地。打开设置和检测模型不会把网页或视频传给 Codex。

## 数据和限制

翻译缓存仅驻留在当前页面的内存中。扩展不读取 Cookie、浏览历史、输入框值或密码字段。它会尽量跳过表单、可编辑区域、代码和隐藏节点，但无法识别所有网页内的隐私内容。若网站为深浅色区域绘制了另一份导航，标记为辅助技术不可见的副本只匹配本地词表。译文被插入页面后，页面脚本可能读到。Chrome 自身翻译和其他扩展的行为不受本扩展控制。

当前为 macOS 上的 Chrome 138+ 设计，目标是英文和含假名的日文网页转简体中文。普通 HTTPS 网页效果最好。受限页面、PDF、图片、跨域内嵌框架、封闭组件、极长段落以及固定高度的复杂布局可能不翻译或出现截断。本地翻译可能误译人名、产品名和片名，纯汉字的日文可能不会被识别。请对照原文核验。

## 源码与维护

| 位置 | 职责 |
| --- | --- |
| `src/reader/` | 网页会话、正文扫描、控件识别、本地队列、精译分批、排版和卡片对齐 |
| `src/video/` | 播放器会话、YouTube 适配、字幕分批、预取、精译、叠层和播放器按钮 |
| `src/shared/` | 偏好校验、站点授权与注册、字幕渲染、翻译请求和取消 |
| `src/popup.js`、`src/options.js`、`src/options/` | 弹窗、设置保存、预览和模型管理 |
| `src/worker.js` | 扩展启动、快捷键、消息来源检查和本机程序转发 |
| `native/` | Chrome 本机消息、Codex 和 Ollama 适配。Codex 在临时会话与只读沙箱内运行，关闭 shell、浏览器、应用、插件和网页搜索等工具 |
| `extension/` | 清单、网页模板、CSS、自动启动脚本、图标、原创海岸插图和[第三方说明](extension/NOTICE.md) |
| `dist/extension/` | 构建后可安装的完整扩展。请勿在此修改源码 |

### 从源码构建

建议使用 Node.js 24。工程依赖只在开发、测试和打包时使用。安装时会为本机连接程序记录当前 Node.js 的路径，迁移 Node.js 后请重新安装，Codex CLI 的路径配置在 `native/codex.cjs` 中。

```sh
npm ci --ignore-scripts
npm test
npm run test:browser
npm run package
```

- `npm test` 会构建、检查静态错误，再运行 tests 目录下全部离线测试，覆盖网页与导航、图片对齐、滚动性能、字幕防闪、迟到响应、权限迁移和消息校验。
- `npm run test:browser` 需要已安装 Chrome。它在独立无头实例里使用本地测试页面和模拟的扩展及模型接口，检查真实布局、深浅色、设置保存、网页还原以及 HTML5 字幕切换。不会打开个人浏览器配置。
- `npm run package` 再次运行离线测试并验证压缩包。包内有完整源码和构建结果，无需 npm 依赖即可安装。Git 忽略构建目录和压缩包。
- 可选的 `node tests/native.cjs --live` 会发送两句自拟例句并使用 Codex 额度。`node tests/ollama.cjs --live` 用本机 deepseek-r1:8b 测试。常规测试不会执行这些调用。
- `node scripts/serve-player.cjs` 会在回环地址的随机端口提供一个静音测试页，含三句自拟英文和 HTML5 字幕轨道。服务十分钟后停止。手动开启混合翻译会使用 Codex 额度。

### 更新和卸载

在项目目录或解压后的完整安装包目录运行 `node install.cjs`。在 Chrome 的扩展程序页重新加载「Hangjian」，再刷新希望使用新版的网页。首次安装时，在开发者模式下加载下列目录。

    ~/Library/Application Support/HangjianReader/extension

卸载时先从 Chrome 扩展程序列表移除「Hangjian」，再运行 `node install.cjs --uninstall` 删除 Hangjian 专用目录和本机连接程序注册文件。这不会移除 ChatGPT、Codex 或 Chrome。

[Chrome 本地翻译接口](https://developer.chrome.com/docs/ai/translator-api) · [Chrome 本机消息](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) · [Codex 非交互式调用](https://developers.openai.com/codex/noninteractive/) · [Codex 登录](https://developers.openai.com/codex/auth/)

## 反馈和贡献

欢迎在 [Issues](https://github.com/trealkk/hangjian/issues) 提交脱敏后的复现步骤、Chrome 版本和预期效果。请勿公开登录信息、私有网址、机密正文、原始字幕或包含账户资料的截图。提交改动前请运行 `npm test`，涉及界面时再运行 `npm run test:browser`。

## 许可证

Copyright © 2026 trealkk

Hangjian 采用 [GNU General Public License v3.0 only](LICENSE)（`GPL-3.0-only`）。软件按现状提供，不附带担保。第三方工具、服务与商标见[第三方说明](extension/NOTICE.md)。
