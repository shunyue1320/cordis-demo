// 接口插件：命名空间 system，接口是 /api/system/<方法名>。
// 它和 api-session 互不相干：任何一个停用、重载，都不影响另一个。
// dsh 里的同类例子：packages/host/plugin-inventory（只读地汇报插件状态）。
import Schema from '@deepseek-ai/schemastery'
import { setTimeout as sleep } from 'node:timers/promises'
import { RemoteError, RemoteService, remote } from '../lib/remote.js'

export const name = 'api-system'

// 状态编号来自 Cordis 的 FiberState：0 等待依赖，2 运行中，3 启动失败
const WAITING = 0
const RUNNING = 2
const FAILED = 3

export class SystemApi extends RemoteService {
  startedAt

  constructor(ctx) {
    super(ctx, 'systemApi', { namespace: 'system' })
    this.startedAt = new Date().toISOString()
  }

  // 汇报程序自身的状态。接口插件和别的插件一样，能读到注册表。
  // apiStartedAt 是这个接口插件自己的启动时间：它被重启过，这个值就会变
  async info() {
    const plugins = { running: 0, waiting: 0, failed: 0 }
    for (const runtime of this.ctx.registry.values()) {
      for (const fiber of runtime.fibers) {
        if (fiber.state === RUNNING) plugins.running += 1
        else if (fiber.state === WAITING) plugins.waiting += 1
        else if (fiber.state === FAILED) plugins.failed += 1
      }
    }
    return { node: process.version, uptime: Math.round(process.uptime()), apiStartedAt: this.startedAt, plugins }
  }

  // 这个接口故意要等一会儿，用来看"客户端断开连接"时会发生什么。
  // gateway 把 HTTP 请求的取消信号通过第二个参数传进来
  async wait(request, signal) {
    try {
      await sleep(request.ms, undefined, { signal })
    } catch (error) {
      if (!signal.aborted) throw error
      throw new RemoteError('system/cancelled', '客户端断开了连接，等待已取消')
    }
    return { waited: request.ms }
  }
}

remote(SystemApi, 'info')
remote(SystemApi, 'wait', { request: Schema.object({ ms: Schema.natural().default(1000) }) })

export function apply(ctx) {
  ctx.plugin(SystemApi)
}
