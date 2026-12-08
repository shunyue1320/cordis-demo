// 插件③：使用服务的插件。
export const name = 'reporter'

// inject：声明"我依赖 greeter 服务"。
// greeter 没就绪时，这个插件会一直等着、不启动；greeter 消失时，它会自动卸载。
export const inject = ['greeter']

export function apply(ctx) {
  ctx.logger.info('reporter 启动')

  // ctx.on 注册的监听器同样归框架管：插件卸载时自动移除。
  ctx.on('clock/tick', (seconds) => {
    // 能直接写 ctx.greeter，是因为上面用 inject 声明过。
    ctx.logger.info('第 %s 秒：%s', seconds, ctx.greeter.greet('世界 me'))
  })
}
