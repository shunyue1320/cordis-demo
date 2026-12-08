// 插件②：提供"服务"。
// 服务就是挂在 ctx 上的一个对象，别的插件通过 ctx.greeter 来使用它。
import { Service } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'

// Config 是一份"配置说明书"：声明这个插件要哪些配置、各是什么类型。
// cordis.yml 里给这个插件的 config 会先按它校验，再交给插件。
export const Config = Schema.object({
  greeting: Schema.string().default('Hello'),
})

export const name = 'greeter'

// 服务是一个继承 Service 的类。传给 super 的名字就是它在 ctx 上的属性名。
export class GreeterService extends Service {
  constructor(ctx, config) {
    super(ctx, 'greeter')
    this.config = config
  }

  greet(who) {
    return `${this.config.greeting}, ${who}!`
  }
}

export function apply(ctx, config) {
  ctx.logger.info('greeter 就绪，问候语是「%s」', config.greeting)
  // 把服务作为一个子插件挂上去。从这一刻起，ctx.greeter 可用。
  ctx.plugin(GreeterService, config)
}
