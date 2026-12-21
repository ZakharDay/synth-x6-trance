import { cpSync } from 'node:fs'
import { basename } from 'node:path'

// Bun встраивает шрифты в CSS. Здесь ссылки на них остаются внешними
// (относительными: fonts/*), а сами файлы копируются в dist/fonts
const externalFonts = {
  name: 'external-fonts',
  setup(build) {
    build.onResolve({ filter: /\.woff2$/ }, (args) => ({
      path: `fonts/${basename(args.path)}`,
      external: true
    }))
  }
}

await Bun.build({
  entrypoints: ['./src/index.html'],
  outdir: './dist',
  minify: true,
  target: 'browser',
  plugins: [externalFonts]
})

cpSync('./src/fonts', './dist/fonts', { recursive: true })
