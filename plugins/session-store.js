// 业务插件：会话的"仓库"。只管存取，完全不知道 HTTP 的存在。
// 对应 dsh 的 packages/session/session-persistence-jsonl（那里写文件，这里放在内存里）。
import { randomUUID } from 'node:crypto'
import { Service } from '@deepseek-ai/cordis'

export const name = 'session-store'

export class SessionStoreService extends Service {
  sessions = new Map()      // id -> 会话

  constructor(ctx) {
    super(ctx, 'sessionStore')
    // 先放两条示例数据
    this.create('第一条会话')
    this.create('第二条会话')
  }

  list() {
    return [...this.sessions.values()]
  }

  create(title) {
    const session = { id: randomUUID(), title, createdAt: new Date().toISOString() }
    this.sessions.set(session.id, session)
    return session
  }

  rename(id, title) {
    const session = this.sessions.get(id)
    if (session) session.title = title
    return session
  }

  remove(id) {
    return this.sessions.delete(id)
  }
}

export function apply(ctx) {
  ctx.plugin(SessionStoreService)
}
