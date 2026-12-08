// 接口插件：命名空间 session，接口是 /api/session/<方法名>。
// 它很薄：校验参数，然后转交给 sessionStore。对应 dsh 的 packages/api/session-controller。
import Schema from '@deepseek-ai/schemastery'
import { RemoteError, RemoteService, remote } from '../lib/remote.js'

export const name = 'api-session'

const Id = Schema.string().required()
const Title = Schema.string().min(1).required()

export class SessionApi extends RemoteService {
  // 用到了 sessionStore 服务：仓库没就绪之前，这个接口插件不会启动
  static inject = ['sessionStore']

  constructor(ctx) {
    // 服务名是 sessionApi；URL 里的命名空间是 session
    super(ctx, 'sessionApi', { namespace: 'session' })
  }

  // 下面每个方法就是一个接口。第一个参数是请求体，第二个是取消信号
  async list() {
    return { items: this.ctx.sessionStore.list() }
  }

  async create(request) {
    const title = request.title.trim()
    if (!title) throw new RemoteError('session/invalid-title', '标题不能全是空格')
    return this.ctx.sessionStore.create(title)
  }

  async rename(request) {
    const session = this.ctx.sessionStore.rename(request.id, request.title)
    if (!session) throw new RemoteError('session/not-found', `没有 id 为 ${request.id} 的会话`)
    return session
  }

  async remove(request) {
    if (!this.ctx.sessionStore.remove(request.id)) {
      throw new RemoteError('session/not-found', `没有 id 为 ${request.id} 的会话`)
    }
    return { removed: request.id }
  }
}

// 相当于 dsh 里的 @Remote('list')。request 是参数说明书，gateway 按它校验请求体
remote(SessionApi, 'list')
remote(SessionApi, 'create', { request: Schema.object({ title: Title }) })
remote(SessionApi, 'rename', { request: Schema.object({ id: Id, title: Title }) })
remote(SessionApi, 'remove', { request: Schema.object({ id: Id }) })

export function apply(ctx) {
  ctx.plugin(SessionApi)
}
