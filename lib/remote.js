// 接口插件的"协议"。接口插件和 gateway 都依赖这个文件，但接口插件不需要认识 gateway。
// 对应 dsh 的 packages/typert/protocol（TypertRemoteService、@Remote、remoteMethods）。
import { Service } from '@deepseek-ai/cordis'

// 接口标记表存放在类的原型上，用这个键
const REMOTE_METHODS = Symbol.for('cordis-demo.remoteMethods')

/**
 * 接口插件的基类。
 * 它首先是一个普通的 Cordis 服务（所以能 inject 别的服务，也能热更新），
 * 另外对外公开一条记录：我是哪个服务、我的接口挂在哪个命名空间下。gateway 靠这条记录找到它。
 */
export class RemoteService extends Service {
  constructor(ctx, serviceKey, options = {}) {
    super(ctx, serviceKey)
    this.remoteBinding = {
      service: this,
      serviceKey,
      namespace: options.namespace ?? serviceKey,
    }
  }
}

/**
 * 把一个方法登记为接口。相当于 dsh 里的装饰器 @Remote('list')。
 * JS 没有装饰器语法，所以写成函数调用，做的事一样：在类的原型上记一张表。
 *
 * @param Class - 接口插件的类
 * @param method - 类里的方法名
 * @param options.name - URL 里的方法名，默认与方法同名
 * @param options.request - 参数说明书（可选），gateway 用它校验请求体
 */
export function remote(Class, method, options = {}) {
  if (typeof Class.prototype[method] !== 'function') {
    throw new TypeError(`remote：${Class.name} 上没有方法 ${method}`)
  }
  const methods = Class.prototype[REMOTE_METHODS] ??= []
  methods.push({
    method,
    exportName: options.name ?? method,
    request: options.request,
  })
}

// 读取一个服务实例的接口标记表
export function remoteMethods(instance) {
  const prototype = Object.getPrototypeOf(instance)
  return prototype === null ? [] : prototype[REMOTE_METHODS] ?? []
}

/**
 * 接口方法用它报告业务上的失败。
 * gateway 会把它原样转成 { ok: false, error: { code, message } }。
 */
export class RemoteError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}
