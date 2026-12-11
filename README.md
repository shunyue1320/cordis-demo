# Cordis 最小 Demo

用 DeepSeek Harness（dsh）自带的插件框架 Cordis 写的小应用。它用的是 dsh 仓库里真实的 Cordis，不是模拟的。

同一个 `plugins/` 目录，两份配置，组成两个应用：

- `cordis.yml`：五个插件的小例子，讲插件、服务、依赖、热更新。
- `cordis.api.yml`：一个带 HTTP 接口的后端，讲“每个接口都是一个插件”，以及 gateway 怎么把请求转给接口插件。

## 它长什么样

```
run.mjs              启动器：创建 Context → 挂上 Loader → 读配置文件（默认 cordis.yml）
cordis.yml           第一个应用的配置
cordis.api.yml       第二个应用的配置：带 HTTP 接口的后端
lib/remote.js        接口插件的"协议"，只有后端接口版用到
plugins/
  clock.js           每秒发一个事件           最普通的插件、ctx.effect
  greeter.js         提供 ctx.greeter 服务    服务（Service）、配置校验
  greeter-loud.js    greeter 的另一个提供方    同名服务可以替换
  reporter.js        使用 greeter、监听事件    用 inject 声明依赖
  watchdog.js        有插件没在运行时提醒一句  查看插件的状态
  webserver.js       HTTP 服务器              后端接口版
  gateway.js         把请求转给接口插件        后端接口版
  session-store.js   会话数据                 后端接口版
  api-session.js     /api/session/*           后端接口版
  api-system.js      /api/system/*            后端接口版
```

第一个应用里，几个插件之间的关系。箭头两边互不认识，全靠 Context 连接：

```
clock ──事件 clock/tick──▶ reporter ◀──服务 ctx.greeter── greeter 或 greeter-loud
```

## 运行

前提：

- Node 24（在 24.22.3 和 24.14.0 上都试过）。
- 旁边的 `../deepseek-harness` 要保留，并且执行过 `pnpm install` 和构建。这个 demo 不复制 Cordis 的代码，只是用软链接指向那份仓库里构建好的包。

```sh
cd cordis-demo
pnpm install    # 只需要一次。只是建几个软链接，不下载东西
node run.mjs
```

输出：

```
2026-12-04 12:01:55 [I] greeter greeter 就绪，问候语是「你好」
2026-12-04 12:01:55 [I] reporter reporter 启动
2026-12-04 12:01:55 [I] hmr watching [ '.' ]
2026-12-04 12:01:56 [I] reporter 第 1 秒：你好, 世界!
2026-12-04 12:01:57 [I] reporter 第 2 秒：你好, 世界!
```

每一行依次是：时间、级别（`I` 信息、`W` 警告、`E` 错误）、是哪个插件打的、内容。

后端接口版是另一份配置，启动方法见下面的“后端接口版”一节。

## 用 VS Code 调试

`.vscode/launch.json` 已配好，按 F5 在三个配置里选一个。关键的一行是 `"runtimeVersion": "24.22.3"`：
从 Dock 启动的 VS Code 环境变量里没有 nvm 的路径，按 PATH 找不到 `node`；这个字段让调试器自己去 `~/.nvm/versions/node/` 下找。

- 断点打在 `plugins/*.js`、`lib/remote.js` 里就行。调试中修改插件文件并保存，热更新照常生效，断点会自动绑到新代码上。
- 前两条配置会跳过 `deepseek-harness` 里的框架代码，F11 单步只停在本 demo 的文件里；第三条不跳过，能走进 Cordis / Loader / HMR 的真实实现（是构建后的 JS，没有 sourcemap）。
- 停止用调试工具栏的红色方块。调“后端接口版”时另开一个终端用 curl 调接口（见下文），断点就会命中。

## 动手做几个实验

让程序一直运行，改完文件看终端。按 Ctrl-C 才会停。

### ① 改一个插件的代码（`plugins/reporter.js`）

把 `第 %s 秒：%s` 改成别的格式并保存。终端多出一行 `[I] hmr reload plugin at plugins/reporter.js`，输出格式变了。

注意秒数没有归零：只有 reporter 换成了新代码，clock 没被动过。

### ② 改提供方的代码（`plugins/greeter.js`）

在 `greet()` 的返回值末尾多加一个 `!` 并保存。greeter 重载了，reporter 也跟着重启了一次（又出现一行 `reporter 启动`）。reporter 的文件没有动过。

这是 `inject` 的作用：reporter 声明了"我依赖 greeter"，所以 greeter 重启时它自动跟着重启。

### ③ 改配置（`cordis.yml`）

把 `greeting: 你好` 改成别的话并保存。效果和实验②一样，只是这次改的是配置。

### ④ 换一个提供方（`cordis.yml`）

给 `greeter` 那一项加上 `disabled: true`，同时删掉 `greeter-loud` 那一项的 `disabled: true`，一次保存。输出变成 `世界！！！`。

reporter 的代码一个字没改：它只认服务名 `greeter`，不关心背后是谁提供的。

### ⑤ 把提供方全部停掉（`cordis.yml`）

把两项都设为 `disabled: true`。不再有每秒的输出，但程序没有崩：

```
[I] watchdog 有插件没在运行：reporter（等待依赖）
```

reporter 在等 greeter 出现，这叫"等待依赖"，不是出错。把任意一个提供方启用，它自动恢复，watchdog 打印"所有插件都恢复运行了"。

### ⑥ 写错配置（`cordis.yml`）

把 `greeting: 你好` 改成 `greeting: 123` 并保存：

```
[E] include ValidationError: invalid config:
                          - $.greeting expected string but got 123 (at greeting, .../cordis.yml:20:15)
                            at greeter (.../cordis.yml:17:3)
```

错误指到了 `cordis.yml` 的第几行第几列。用旧配置的 greeter 还在继续运行，每秒的输出没有断。改回去就恢复了。

如果程序启动时配置就是错的，没有旧实例可以保留，会是另一种样子：终端出现同样的 `ValidationError`，然后 watchdog 提示 `reporter（等待依赖）、greeter（启动失败）`。改好配置后两者都会恢复，watchdog 打印"所有插件都恢复运行了"。

### ⑦ 写错代码

- **语法错误**（比如随便删一个括号）：终端打印 `[W] hmr SyntaxError ...`，旧版本继续运行。修好后自动换成新代码。
- **`apply` 里抛异常**（在 reporter 的 `apply` 第一行加 `throw new Error('boom')`）：终端打印 `[W] hmr failed to reload plugin at plugins/reporter.js`，然后换回旧版本继续运行。修好后自动换成新代码。

两种情况程序都不会退出，其它插件也不受影响。

## 两个容易踩的坑

**只改 `name` 不会立刻生效。** 把某一项的 `name` 改掉、别的什么都不改：保存后没有任何反应，也不报错，旧插件继续运行。
原因是 Loader 只在条目的 `config` 变化时重启插件（`vendor/loader/src/config/entry.ts` 的 `update()`）。新的 `name` 要等这一项下次启动时才会被导入，比如先加 `disabled: true`、再去掉。

**换提供方要在一次保存里改两处。** 如果先启用 `greeter-loud`、再停用 `greeter`，分两次保存，第一步时服务名已被占用，后启动的那个会失败：

```
[E] loud-greeter-service Error: service "greeter" has been registered at <GreeterService>
[I] watchdog 有插件没在运行：LoudGreeterService（启动失败）
```

同一个服务名同一时间只能有一个提供方。先启动的那个照常工作。
失败的插件不会自己重试，把失败的那一项先设为 `disabled: true` 再去掉，它才会重新启动。

## 一次热更新是怎么发生的

以"改了 `plugins/reporter.js`"为例：

1. 保存文件。
2. hmr 插件发现文件变了。它先看这个文件是不是已经加载过的模块。
3. 是，就走"换模块"：把 Node 模块缓存里的这一项清掉，重新 `import()`，拿到新的插件。语法错误在这一步暴露，所以旧版本不受影响。
4. 卸载旧插件。reporter 用 `ctx.on` 登记的监听器随之移除。
5. 用新插件启动：重新执行 `apply(ctx)`。这一步抛错的话，hmr 会换回旧版本。
6. 打印 `hmr reload plugin at plugins/reporter.js`。

如果变的是 `cordis.yml`，hmr 不自己处理，而是通知 include 插件（负责读这份配置的那个）重新读文件。
include 按 `id` 对比新旧条目，把变化交给 Loader：新增的挂载，删掉的卸载，`config` 变了的重启，`disabled` 变了的停用或启用。
这也是为什么配置里每一项都要写 `id`。

## 后端接口版：每个接口都是一个插件

同一个 `plugins/` 目录换一份配置，就是一个带 HTTP 接口的后端。这一版讲 dsh 的后端是怎么搭的：
gateway 自己不实现任何接口，每个接口都属于一个插件。

### 启动

```sh
node run.mjs cordis.api.yml     # 或者 pnpm start:api
```

```
2026-12-08 11:04:15 [I] hmr watching [ '.' ]
2026-12-08 11:04:15 [I] web-server-service 监听 http://127.0.0.1:3091
2026-12-08 11:04:17 [I] gateway session/create 成功 0ms
```

第三行是来了一个请求。端口在 `cordis.api.yml` 的 `webserver` 一项里改。

### 请求的格式

另开一个终端：

```sh
curl -X POST http://127.0.0.1:3091/api/session/create \
  -H 'content-type: application/json' \
  -d '{"title":"我新建的会话"}'
```

```json
{"ok":true,"value":{"id":"221253ee-39cb-4537-bbb1-c0588938a05f","title":"我新建的会话","createdAt":"2026-12-08T03:01:28.808Z"}}
```

- 只接受 `POST`，请求头 `Content-Type` 必须是 `application/json`，请求体是一个 JSON 对象。
- URL 是 `/api/<命名空间>/<方法名>`。命名空间和方法名都来自接口插件，见下一节。
- 请求体就是接口方法的第一个参数。
- 结果统一是 `{ ok: true, value }` 或者 `{ ok: false, error: { code, message } }`。

现有的接口：

| 接口 | 作用 | 请求体 |
|---|---|---|
| `session/list` | 列出所有会话 | 空 |
| `session/create` | 新建会话 | `{ "title": "我的会话" }` |
| `session/rename` | 改名 | `{ "id": "...", "title": "新名字" }` |
| `session/remove` | 删除 | `{ "id": "..." }` |
| `system/info` | Node 版本、运行时长、各状态的插件数量 | 空 |
| `system/wait` | 等一会儿再返回，用来看取消 | `{ "ms": 1000 }` |

失败分两种：

| 情况 | HTTP 状态码 | 例子 |
|---|---|---|
| HTTP 请求本身不合格 | 4xx | 用了 GET（404）、`Content-Type` 不对（415）、请求体不是 JSON（400） |
| 请求合格，但处理失败 | 200，结果里是 `ok: false` | 参数不对、没有这个接口、业务规则不满足 |

第二种也返回 200，是照搬 dsh 的做法：同样的结果格式还要通过 WebSocket 传，那里没有状态码，所以成败都写在结果里。

### 它是怎么搭起来的

```
curl ──▶ webserver ──▶ gateway ──▶ api-session ──▶ session-store
        监听端口      找到接口     校验参数       存数据
                     调用它       转交过去
```

dsh 的后端分成几层，demo 里每层对应一个文件：

| 层 | 做什么 | Demo 里 | dsh 里 |
|---|---|---|---|
| 协议 | 规定接口插件的样子：一个基类，加一个"把方法登记为接口"的办法 | `lib/remote.js` | `packages/typert/protocol` |
| HTTP 服务器 | 监听端口，把请求交给登记过的处理函数 | `plugins/webserver.js` | `packages/host/webserver` |
| 网关 | 把 `/api/<命名空间>/<方法>` 转给对应的接口插件 | `plugins/gateway.js` | `packages/api/gateway` |
| 接口插件 | 一个 Cordis 服务，里面的方法就是接口 | `plugins/api-session.js`、`plugins/api-system.js` | `packages/api/*`，比如 `session-controller` |
| 业务插件 | 只管数据，不知道 HTTP 的存在 | `plugins/session-store.js` | `packages/session/session-persistence-jsonl` |

最关键的一点在 `plugins/gateway.js` 的 `resolve()` 函数：**gateway 里没有路由表。**

每来一个请求，它遍历当前所有已注册的服务，看哪一个公开的命名空间等于 URL 里的命名空间，并且它的标记表里有这个方法名。找到了就调用，找不到就回答 `gateway/invocation-unavailable`。

所以接口插件不需要认识 gateway，它只做两件事：

1. 继承 `RemoteService`，在构造函数里声明自己的命名空间。
2. 用 `remote(类, '方法名')` 把一个方法登记为接口。

dsh 里第二步是装饰器 `@Remote('list')`。JS 没有装饰器语法，所以写成函数调用，做的事一样：在类的原型上记一张表。

这样就得到了"每个接口都是一个插件"：加一个接口插件，gateway 一行不用改；停用一个接口插件，它的接口自动消失。

### 动手做几个实验

保持程序运行，另开一个终端用 curl 调用。

#### ⑧ 停用一个接口插件（`cordis.api.yml`）

给 `api-session` 那一项加上 `disabled: true` 并保存。`session/list` 返回：

```
{"ok":false,"error":{"code":"gateway/invocation-unavailable","message":"没有正在运行的接口插件提供 session/list"}}
```

`system/info` 照常工作。把 `disabled` 去掉，接口恢复，之前建的会话还在：数据在 `session-store` 里，它没动过。

#### ⑨ 热重载一个接口插件（`plugins/api-session.js`）

让 `list()` 多返回一个字段并保存。下一次调用的结果就变了，不用重启，已建的会话也还在。

#### ⑩ 停用数据仓库（`cordis.api.yml`）

给 `session-store` 那一项加上 `disabled: true`。终端出现：

```
[I] watchdog 有插件没在运行：SessionApi（等待依赖）
```

`session/list` 返回 `gateway/invocation-unavailable`，`system/info` 照常。
恢复之后接口自动恢复，但数据回到了两条示例，因为仓库自己重启了。dsh 把这类数据写在磁盘上，重启不丢。

#### ⑪ 重载 gateway 和 webserver

在 `plugins/gateway.js` 末尾加一个空行并保存：只有 gateway 被重载，接口插件不动。

`system/info` 返回的 `apiStartedAt` 是接口插件自己的启动时间，重载 gateway 前后它不变。对 `plugins/webserver.js` 做同样的实验：端口先释放再重新监听，接口照常可用。

#### ⑫ 客户端中途断开

```sh
curl -m 1 -X POST http://127.0.0.1:3091/api/system/wait \
  -H 'content-type: application/json' -d '{"ms":5000}'
```

让接口等 5 秒，但 curl 1 秒就断开。终端里出现 `system/wait system/cancelled 1004ms`：接口方法通过第二个参数 `signal` 得知客户端断了，立刻停止等待。

### 自己加一个接口插件

新建 `plugins/api-note.js`：

```js
import Schema from '@deepseek-ai/schemastery'
import { RemoteService, remote } from '../lib/remote.js'

export const name = 'api-note'

export class NoteApi extends RemoteService {
  notes = ['第一条笔记', '第二条笔记']

  constructor(ctx) {
    super(ctx, 'noteApi', { namespace: 'note' })
  }

  async list() {
    return { items: this.notes }
  }

  async create(request) {
    this.notes.push(request.text)
    return { items: this.notes }
  }
}

remote(NoteApi, 'list')
remote(NoteApi, 'create', { request: Schema.object({ text: Schema.string().min(1).required() }) })

export function apply(ctx) {
  ctx.plugin(NoteApi)
}
```

在 `cordis.api.yml` 里加一项：

```yaml
- id: api-note
  name: './plugins/api-note.js'
```

保存后就能调用：

```sh
curl -X POST http://127.0.0.1:3091/api/note/create \
  -H 'content-type: application/json' -d '{"text":"第三条"}'
```

gateway 一行没改。

这个例子的数据放在接口插件自己身上，所以重载 `api-note.js` 数据会丢。`session` 的做法是把数据放到单独的插件里。

**接口不能重名。** 两个接口插件导出了同一个命名空间下的同名方法时，调用它返回 `gateway/ambiguous-endpoint`。

### 为了精简省掉了什么

- **鉴权和来源检查。** dsh 的请求要带访问令牌，还会检查 Host 和 Origin，防的是别的网页冒用你的身份调用本机接口。demo 只监听 `127.0.0.1`，没有任何检查，不要照搬到真实项目里。
- **流式接口。** dsh 的回复是模型边生成边推送的，走 WebSocket。demo 只有一次请求一次响应。
- **参数校验的来源。** dsh 从 TypeScript 类型自动生成；demo 在 `remote()` 里手写 Schema。
- **请求体的外层包装。** dsh 的请求体外面包了一层 `{ type: 'client-request', rpcId, method, payload }`，因为 WebSocket 上同时跑着很多次调用，要靠 `rpcId` 区分。
- **webserver 的其它能力。** 压缩、HTTPS、WebSocket 升级。

## Cordis 的几个概念，各在哪个文件里

| 概念 | 是什么 | 在哪看到 |
|---|---|---|
| Context | 整个应用的"插座板"，插件、服务、事件都挂在它上面 | `run.mjs` 创建它，每个 `apply(ctx)` 收到它 |
| 插件 | 一个模块，导出 `apply(ctx, config)`，还可以导出 `name`、`inject`、`Config` | `plugins/*.js` |
| `ctx.effect(开启函数)` | 把"怎么收尾"登记给框架。插件卸载时，框架自动调用开启函数返回的那个函数 | `plugins/clock.js` 的定时器 |
| 服务 | 挂在 Context 上的对象（这里是 `ctx.greeter`），写法是继承 `Service` 的类 | `plugins/greeter.js` |
| `inject` | 声明"我依赖哪些服务"。依赖没就绪就不启动，依赖重启时自己跟着重启 | `plugins/reporter.js` |
| 事件 | `ctx.emit` 发、`ctx.on` 收，发送方和接收方互不认识 | clock 发，reporter 收 |
| `Config` | 配置说明书。配置先按它校验，再交给插件 | `plugins/greeter.js` |
| Loader | 读 `cordis.yml`，按它加载、卸载插件 | `cordis.yml` |
| 状态 | 每个插件都有状态：等待依赖、运行中、启动失败…… | `plugins/watchdog.js` |
| 接口插件 | 一个服务，用 `remote()` 把方法登记成 HTTP 接口，gateway 按命名空间找到它 | `plugins/api-session.js` |

## 和上一个 demo（dsh-hot-update-demo）的关系

那个 demo 演示的是**浏览器里**的热更新：Host 把新脚本推给页面，页面卸载旧插件、挂载新插件。
这个 demo 演示的是**Node 进程里**的热更新，用的是 dsh 真实的 Cordis。两边是同一个套路：
卸载旧的（框架自动调用登记过的收尾函数）→ 执行新代码的 `apply`。

那个 demo 里手写的 `createPluginContext`（`effect`、`dispose`）和 `ctx.slots`，对应这里真实的 `ctx.effect` 和服务。

## 和 dsh 源码的对应关系

| Demo 里的 | dsh 里 |
|---|---|
| `run.mjs` 的三步 | `packages/boot/app-boot/src/index.ts` 的 `boot()`：同样的 `new Context()` → `ctx.plugin(Loader)` → 挂载配置 |
| `cordis.yml` 和 `package.json` 放在同一个目录 | dsh 的 profile 目录就是这个结构。它的 `cordis.yml` 是个空列表，插件条目来自 `package.json` 里 `dsh.profile.bundles` 列出的 bundle |
| `package.json` 里的 `link:` 依赖 | `vendor/cordis`、`vendor/loader`、`vendor/include`、`vendor/timer`、`vendor/logger-console`、`vendor/schemastery`，热更新是 `packages/boot/hmr` |
| `reporter.js` 导出的 `name`、`inject`、`apply` | `packages/client/hmr/src/index.ts` 导出的正是 `name`、`inject`、`Config`、`apply` 四样 |
| `GreeterService` | `packages/api/session-controller/src/index.ts` 的 `SessionController`，也是 `Service` 的子类 |
| 改了 greeter，reporter 跟着重启 | dsh 里改一个服务插件，所有 inject 它的插件都会重启 |
| `lib/remote.js` 的 `RemoteService` 和 `remote()` | `packages/typert/protocol` 的 `TypertRemoteService` 和 `@Remote` |
| `plugins/api-session.js` 的 `SessionApi` | `packages/api/session-controller/src/index.ts` 的 `SessionController`，写法相同：继承基类、声明命名空间、登记方法 |
| `gateway.js` 里遍历服务找接口的 `resolve()` | `packages/api/gateway` 的 `resolveSrcDescriptor()` |
| `webserver.js` 和 `gateway.js` | `packages/host/webserver` 和 `packages/api/gateway`。两层之间还有 `packages/client/connection`，负责令牌认证、Host 和 Origin 检查 |

## 说明

- 插件用纯 JavaScript 写，是为了不需要构建。dsh 的插件用 TypeScript 写，写法一样，只是多了类型标注。
- 想看更完整的讲解，仓库里有教程：`deepseek-harness/docs/cordis-tutorial/`（中文版是 `.zh.md`）。
- demo 链接的是 harness 仓库构建出来的包。重新构建 harness 之后，demo 用的就是新的构建。
