// 启动器：整个 Cordis 应用从这十来行开始。
// 它和 deepseek-harness/vendor/cordis/bin.js 是一样的，只是多了注释。
import { Context } from '@deepseek-ai/cordis'
import { pathToFileURL } from 'node:url'
import Loader from '@deepseek-ai/cordis-plugin-loader'

// 1. 根 Context：把它理解成整个应用的"插座板"，所有插件和服务都插在它上面。
const ctx = new Context()
// 告诉 Loader：配置里的相对路径（比如 ./plugins/clock.js）以当前目录为基准。
ctx.baseUrl = pathToFileURL(process.cwd()).href + '/'

// 2. 挂上 Loader。它负责读配置，再按配置去加载、卸载插件。
await ctx.plugin(Loader)

// 3. 让 Loader 去读配置文件。默认读 cordis.yml，也可以在命令行指定另一份。
//    从这一步起，这个应用由哪些插件组成，全看那个文件。
await ctx.loader.create({
  name: '@deepseek-ai/cordis-plugin-include',
  config: { path: process.argv[2] ?? './cordis.yml' },
})


// 启动命令： node run.mjs cordis.api.yml