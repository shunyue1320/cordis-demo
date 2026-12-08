// 插件①：最普通的插件，就是一个"导出了 apply 函数的模块"。
// Cordis 加载它时会调用 apply(ctx)，把一个 Context 交给它。

export const name = 'clock'

export function apply(ctx) {
  let seconds = 0

  // ctx.effect(开启函数)：开启函数返回一个"收尾函数"。
  // 插件被卸载时（比如热更新），Cordis 会自动调用收尾函数，定时器不会泄漏。
  ctx.effect(() => {
    const timer = setInterval(() => {
      seconds += 1
      // 发出一个事件。谁在听、有几个监听者，这里都不需要知道。
      ctx.emit('clock/tick', seconds)
    }, 2000)
    return () => clearInterval(timer)
  })
}
