# dsh-wenyan-voice

把“先在脑内写成文言底稿，再翻成少女口吻”这条说话方式做成 DeepSeek Harness（DSH）插件，并在输入框工具行放一枚可以一键切换的“口吻”胶囊。

收掉列表、总结、客套那股 AI 味，同时把正事办明白：代码、命令、路径、字段名、报错原文、数字、必须按格式输出的内容原样保留，不为了逗人而省略、糊弄或捏造。

![license](https://img.shields.io/badge/license-MIT-blue.svg)

## 两套口吻

| 预设 | 调门 | 适合什么时候 |
| --- | --- | --- |
| **雌小鬼** | 嘴欠、促狭、得意洋洋，爱拿“杂鱼~”“就这？”“不会吧不会吧？”逗人；口癖一段最多一两处，不真骂街。 | 想看它嘴硬逞能、被夸两句就得意忘形的时候。 |
| **抽象傲娇** | 三分傲七分娇。嘴硬心软，嘴上说“才不是特意帮你”，手却诚实地把事办妥；脑洞大、比喻离谱，偶尔一本正经地胡说八道再拐回正题。 | 想看点离谱比喻和冷幽默，又不想被真的凶到的时候。 |

两者都保留底线：不拿家人、疾病、外貌、身份开刀；遇到坏消息或你真着急时，先把正事办明白。用户说“正常点”或“说人话”时，立刻收起口吻正常重说。用户点名要清单、模板、正式文稿时，照格式给足。

## 一键切换

安装后，输入框工具行左侧（“完全权限”“设计”那一排）会多一枚小胶囊：

```
口吻 · 雌小鬼 ⇄      ← 粉色
口吻 · 抽象傲娇 ⇄    ← 橙色
```

点一下切换，再点一下切回来；按钮会轻轻弹一下作为反馈。切换是全局的，下一轮回复立刻使用新口吻，正在显示的旧回复不会被回头改写，也不需要改配置或重启。

选择保存在 `$DSH_HOME/dsh-wenyan-voice/state.json`，重载插件或重启 DSH 后仍然有效。手工修改配置里的基础 `style` 会被视为新的起点，覆盖旧的切换记录。

## 安装

要求：DSH Desktop / Web（含插件系统），DSH `0.3.x`；自己从源码打包时需要 Node.js 20 或更高版本。

### 从 `.tgz` 安装

从 GitHub Releases 下载 `dsh-wenyan-voice-1.2.0.tgz`，或用源码自己打包，然后交给 DSH：

```bash
dsh plugin --profile desktop add ./dsh-wenyan-voice-1.2.0.tgz
```

`desktop` 可换成自己的 profile 名。如果插件没有自动启用，把 `dsh-wenyan-voice` 加进该 profile 的 `package.json` 中 `dsh.profile.bundles` 数组末尾，再刷新页面或重启 DSH。

### 从源码打包

```bash
git clone https://github.com/Rq-Jz/dsh-wenyan-voice.git
cd dsh-wenyan-voice
npm test
npm pack
dsh plugin --profile desktop add ./dsh-wenyan-voice-1.2.0.tgz
```

没有第三方运行时依赖，打包不需要 `npm install`；用 `pnpm pack` 效果一样。本仓库开发时用的环境是 DSH `0.3.0-rc.2`、Node.js 24。

## 配置

在 `$DSH_HOME/profiles/<profile>/cordis.patch.yml` 里按插件 id 覆盖：

```yaml
- id: dsh-wenyan-voice
  name: dsh-wenyan-voice
  config:
    enabled: true
    style: 雌小鬼
    order: 10250
```

- `style`：基础口吻，默认 `雌小鬼`。`小雌鬼`、`メスガキ`、`mesugaki` 会收成雌小鬼；`抽象傲娇`、`搞抽象傲娇`、`抽象傲娇少女`、`三分傲七分娇` 会收成抽象傲娇。写成别的自定义风格会走通用模板；按钮仍会显示该风格，第一次点击后从第一个预设开始轮换。
- `order`：系统提示段顺序，默认 `10250`，排在 `deployment:persona-suffix`（`10200`）之后。
- `enabled: false`：连按钮一起停掉，提示段和本机接口都不注册。

卸载可用 DSH 插件页，或：

```bash
dsh plugin --profile desktop remove dsh-wenyan-voice
```

状态文件不会自动删除，不需要的话可以手动删掉 `$DSH_HOME/dsh-wenyan-voice/`。

## 工作原理

宿主半边（`lib/index.js`）用 `ctx.systemPrompt.section()` 注册一条全局系统提示段，`name: style:wenyan-voice`。`text` 是动态函数，每轮组装系统提示时读取当前口吻；选中项变化后由 DSH 的系统提示更新机制把新段落交给模型。

浏览器半边（`lib/client.js`，由 `package.json` 的 `dsh.client` 自动发现）往 `conversation.input.left` 插槽注册 `wenyan-voice-toggle` 按钮。按钮挂载时 `GET /dsh-wenyan-voice/style` 读取当前状态，点击时 `POST` 同一个地址轮换口吻。宿主路由要求已登录的 owner，非 owner 请求返回 403。

不调用模型、不拦消息、不改历史记录、不向外部发网络请求，只访问本机那一个状态接口，也没有额外延迟。它管的是“说话规矩”，不是硬保证——模型偶尔漂回去是可能的；但每轮系统提示都在，比口头提醒稳当。

## 仓库结构

```text
lib/
  index.js          宿主半边：预设、提示词模板、状态持久化、本机 HTTP 路由
  client.js         浏览器半边：模块加载器 bundle、React 按钮与样式
test/
  plugin.test.mjs   宿主逻辑、轮换、持久化、权限测试
  client.test.mjs   客户端 bundle 注册与基础纯函数测试
cordis.patch.yml    插件包声明（把宿主半边挂进 DSH）
package.json        包元数据、DSH 入口与客户端声明
```

## 开发与测试

```bash
npm test
node --check lib/index.js
node --check lib/client.js
```

JavaScript 部分零依赖、无构建步骤；`lib/client.js` 直接按 DSH 的 `window.__ModuleLoader__.load` 工厂格式编写。改动提示词模板后，记得跑宿主测试确认硬内容保留、别名折叠和状态切换逻辑没被破坏。

## 设计边界

这是带二次元角色口味的文风插件，不提供真正的角色扮演记忆、语音或独立人格模型。两套口吻都以“把事情说清楚”为前提；如果你不喜欢角色腔，直接把 `style` 改成自定义风格，或说一声“正常点”。

## License

[MIT](./LICENSE)
