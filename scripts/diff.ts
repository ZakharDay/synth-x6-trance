// Сравнение патчей: bun run diff <A> <B> — id (v001) или файлы
import './silent.ts'

import { diff } from '../src/tools/diff.ts'
import { loadValid, run } from './load.ts'

await run(async () => {
  const [a, b] = process.argv.slice(2)
  if (!a || !b) throw new Error('Нужны два патча: bun run diff v001 v002')
  console.log(diff(await loadValid(a), await loadValid(b)))
})
