// 基础设施插件：HTTP 服务器。对应 dsh 的 packages/host/webserver。
// 它只做两件事：监听端口；把请求交给登记过的处理函数。它自己不认识任何接口。
import { createServer } from 'node:http'
import { Service } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'

export const name = 'webserver'

export const Config = Schema.object({
  port: Schema.natural().default(3091),
})

// 服务：别的插件通过 ctx.webServer 使用它
export class WebServerService extends Service {
  server
  routes = new Map()      // 路径前缀 -> 处理函数

  constructor(ctx, config) {
    super(ctx, 'webServer')
    this.server = createServer((req, res) => this.dispatch(req, res))
    this.server.on('error', error => {
      ctx.logger.error(`监听失败：${error.message}`)
      ctx.fiber.dispose()
    })
    this.server.listen(config.port, '127.0.0.1', () => {
      ctx.logger.info(`监听 http://127.0.0.1:${config.port}`)
    })
    // 卸载时关闭服务器。不关的话端口一直被占着，重载后的新实例就监听不上
    ctx.effect(() => () => new Promise(resolve => {
      this.server.closeAllConnections()
      this.server.close(resolve)
    }))
  }

  // 登记一个处理函数：路径以 path 开头的请求都交给它。返回"取消登记"的函数
  register(path, handler) {
    this.routes.set(path, handler)
    return () => { this.routes.delete(path) }
  }

  dispatch(req, res) {
    const { pathname } = new URL(req.url, 'http://localhost')
    for (const [path, handler] of this.routes) {
      if (pathname === path || pathname.startsWith(`${path}/`)) {
        handler(req, res)
        return
      }
    }
    sendJson(res, 404, {
      ok: false,
      error: { code: 'http/not-found', message: `没有插件处理 ${req.method} ${pathname}` },
    })
  }
}

function sendJson(res, status, value) {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

export function apply(ctx, config) {
  ctx.plugin(WebServerService, config)
}
