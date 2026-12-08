// 插件④：greeter 服务的另一个"提供方"。
// 服务名同样是 greeter，所以使用方（reporter）一行代码都不用改就能换成它。
import { Service } from '@deepseek-ai/cordis'

export const name = 'greeter-loud'

export class LoudGreeterService extends Service {
  constructor(ctx) {
    super(ctx, 'greeter')
  }

  greet(who) {
    return `${who.toUpperCase()}！！！`
  }
}

export function apply(ctx) {
  ctx.logger.info('greeter-loud 就绪（大声版）')
  ctx.plugin(LoudGreeterService)
}
