// 基础设施插件：接口网关。对应 dsh 的 packages/api/gateway。
// 它自己不实现任何业务接口，只做一件事：
// 把 POST /api/<命名空间>/<方法> 的请求，转给"声明了这个接口"的那个接口插件。
import Schema from '@deepseek-ai/schemastery'
import { RemoteError, remoteMethods } from '../lib/remote.js'

export const name = 'gateway'

// 需要 webServer 服务：它没就绪之前，gateway 不会启动
export const inject = ['webServer']

export const Config = Schema.object({
  prefix: Schema.string().default('/api'),
})

// 命名空间和方法名允许的字符：字母、数字、-、_，以字母或数字开头
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9_-]*$/

export function apply(ctx, config) {
  const { prefix } = config

  // 向 webserver 登记："以 /api 开头的请求交给我"。
  // 写在 ctx.effect 里，gateway 被卸载时这条登记自动撤销
  ctx.effect(() => ctx.webServer.register(prefix, (req, res) => {
    handle(req, res).catch(error => {
      ctx.logger.error(error)
      if (!res.headersSent) sendJson(res, 500, failure(error))
    })
  }))

  async function handle(req, res) {
    const { pathname } = new URL(req.url, 'http://localhost')
    const endpoint = pathname.slice(prefix.length + 1)       // 形如 session/list
    const [namespace, method, extra] = endpoint.split('/')
    const wellFormed = pathname.startsWith(`${prefix}/`) && extra === undefined
      && SEGMENT.test(namespace) && SEGMENT.test(method)

    // ---- 下面几步只检查 HTTP 请求本身合不合格，不合格就用 4xx 回绝 ----
    if (req.method !== 'POST' || !wellFormed) {
      return sendJson(res, 404, reject('http/not-found',
        `没有接口 ${req.method} ${pathname}。接口的写法是 POST ${prefix}/<命名空间>/<方法>`))
    }
    const type = req.headers['content-type']?.split(';')[0].trim().toLowerCase()
    if (type !== 'application/json') {
      return sendJson(res, 415, reject('http/unsupported-media-type', '请求头 Content-Type 必须是 application/json'))
    }
    let body
    try {
      body = JSON.parse(await readBody(req) || '{}')
    } catch {
      return sendJson(res, 400, reject('http/bad-json', '请求体不是合法的 JSON'))
    }
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      return sendJson(res, 400, reject('http/bad-request', '请求体必须是一个 JSON 对象'))
    }

    // 客户端断开连接时，通过 signal 告诉接口方法
    const controller = new AbortController()
    res.on('close', () => { if (!res.writableEnded) controller.abort() })

    // ---- 请求合格了，之后的成败都放在结果里，HTTP 状态一律 200 ----
    const started = Date.now()
    let result
    try {
      const { service, marker } = resolve(namespace, method)
      const request = marker.request === undefined ? body : await validate(marker.request, body)
      result = { ok: true, value: await service[marker.method](request, controller.signal) }
    } catch (error) {
      result = failure(error)
      if (result.error.code === 'gateway/internal') ctx.logger.error(error)
    }
    ctx.logger.info(`${endpoint} ${result.ok ? '成功' : result.error.code} ${Date.now() - started}ms`)
    sendJson(res, 200, result)
  }

  // 核心的一步：按"命名空间 + 方法名"找到当前的接口插件。
  // 做法照搬 dsh 的 gateway：遍历所有已注册的服务，看哪一个公开的命名空间匹配、并且标记表里有这个方法。
  // 没有"注册路由"这个步骤，所以接口插件一加载，接口就出现；一卸载，接口就消失。
  function resolve(namespace, method) {
    const found = []
    for (const [serviceKey, definition] of Object.entries(ctx.reflect.props)) {
      if (definition.type !== 'service') continue
      const live = ctx.get(serviceKey)                     // 没在运行的服务，得到 undefined
      const binding = live?.remoteBinding
      if (binding === undefined || binding.namespace !== namespace) continue
      const marker = remoteMethods(binding.service).find(item => item.exportName === method)
      if (marker !== undefined) found.push({ service: binding.service, marker })
    }
    if (found.length === 0) {
      throw new RemoteError('gateway/invocation-unavailable', `没有正在运行的接口插件提供 ${namespace}/${method}`)
    }
    if (found.length > 1) {
      throw new RemoteError('gateway/ambiguous-endpoint', `有多个接口插件都提供 ${namespace}/${method}`)
    }
    return found[0]
  }
}

// 按 Standard Schema 接口校验请求体（schemastery 的 Schema 都实现了它）
async function validate(schema, value) {
  const result = await schema['~standard'].validate(value)
  if (result.issues) {
    throw new RemoteError('gateway/invalid-arguments', result.issues.map(issue => issue.message).join('；'))
  }
  return result.value
}

// RemoteError 是接口方法主动报告的失败，原样转成结果；其它错误算 gateway 内部错误
function failure(error) {
  if (error instanceof RemoteError) {
    return { ok: false, error: { code: error.code, message: error.message } }
  }
  return {
    ok: false,
    error: {
      code: 'gateway/internal',
      message: error instanceof Error ? error.message : String(error),
    },
  }
}

function reject(code, message) {
  return { ok: false, error: { code, message } }
}

function sendJson(res, status, value) {
  if (res.destroyed || res.writableEnded) return
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

async function readBody(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  return Buffer.concat(chunks).toString('utf8')
}
