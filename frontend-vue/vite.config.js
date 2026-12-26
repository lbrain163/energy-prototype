import {defineConfig} from 'vite'
import vue from '@vitejs/plugin-vue'
const local = 'http://127.0.0.1:' + (process.env.PORT || '8080')
export default defineConfig(({command}) => ({
  base: command === 'build' ? './' : '/',
  plugins: [
    vue(),
    {
      name: 'shared-workbench-styles',
      // Keep development bookmarks from the former Vue entry working.
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const url = new URL(req.url, local)
          if (url.pathname !== '/shared/ontology-demo/index.html' || url.searchParams.get('from') !== 'vue') return next()
          res.writeHead(302, {Location: '/#/ontology'})
          res.end()
        })
      },
      transformIndexHtml() {
        return ['chat','work','common','screen'].map(name => ({
          tag:'link', injectTo:'head', attrs:{rel:'stylesheet',href:'../shared/'+name+'.css'}
        }))
      }
    }
  ],
  server: {proxy: {'/api/':local, '/shared/':local, '/vue/':local}}
}))
