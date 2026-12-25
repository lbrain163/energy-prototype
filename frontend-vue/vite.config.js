import {defineConfig} from 'vite'
import vue from '@vitejs/plugin-vue'
const local = 'http://127.0.0.1:' + (process.env.PORT || '8080')
export default defineConfig(({command}) => ({
  base: command === 'build' ? './' : '/',
  plugins: [
    vue(),
    {
      name: 'shared-workbench-styles',
      transformIndexHtml() {
        return ['chat','work','common','screen'].map(name => ({
          tag:'link', injectTo:'head', attrs:{rel:'stylesheet',href:'../shared/'+name+'.css'}
        }))
      }
    }
  ],
  server: {proxy: {'/api/':local, '/shared/':local, '/vue/':local}}
}))
