import { resolve, sep } from 'path'
import index from './src/index.html'

const SAMPLES_DIR = resolve('./src/samples')

const server = Bun.serve({
  port: 3000,
  routes: {
    '/': index,
    '/samples/*': async (req) => {
      const url = new URL(req.url)
      const relPath = decodeURIComponent(
        url.pathname.replace(/^\/samples\//, '')
      )
      const filePath = resolve(SAMPLES_DIR, relPath)

      // Защита от выхода за пределы папки samples (например, через ../)
      if (!filePath.startsWith(SAMPLES_DIR + sep)) {
        return new Response('Forbidden', { status: 403 })
      }

      // Разрешаем отдавать только .wav файлы
      if (!filePath.toLowerCase().endsWith('.wav')) {
        return new Response('Not Found', { status: 404 })
      }

      const file = Bun.file(filePath)
      if (!(await file.exists())) {
        return new Response('Not Found', { status: 404 })
      }

      return new Response(file)
    }
  }
})

console.log(`Listening on ${server.url}`)
