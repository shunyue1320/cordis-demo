// 插件⑤：状态观察员。平时不说话，只在有插件"等待依赖"或"启动失败"时打印一行。
// 它用到的是 Context 的注册表（ctx.registry）：每个插件当前的状态都能从里面看到。
//
// 状态编号来自 deepseek-harness/vendor/cordis/src/fiber.ts 里的 FiberState。
// 那是一个 TypeScript 的 const enum，构建后运行时取不到，所以这里照着写一份。
const STATE = ['等待依赖', '加载中', '运行中', '启动失败', '已卸载', '卸载中']

export const name = 'watchdog'

export function apply(ctx) {
  let last = ''

  ctx.effect(() => {
    const timer = setInterval(() => {
      // 注册表里是"加载过的每一种插件"，每一种可能有多个实例（fiber）。
      // 只关心两种稳定的状态：0 等待依赖、3 启动失败。中间状态一闪而过，不管。
      const stuck = [...ctx.registry.values()]
        .flatMap(runtime => [...runtime.fibers])
        .filter(fiber => fiber.state === 0 || fiber.state === 3)
        .map(fiber => `${fiber.name}（${STATE[fiber.state]}）`)
        .join('、')
      if (stuck === last) return
      last = stuck
      ctx.logger.info(stuck ? `有插件没在运行：${stuck}` : '所有插件都恢复运行了')
    }, 500)
    return () => clearInterval(timer)
  })
}
