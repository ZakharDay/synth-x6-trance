// Сравнение патчей: bun run diff <A> <B> [--full | --short] — id (v001) или файлы
import './silent.ts'

import { diff } from '../src/tools/diff.ts'
import { loadValid, run } from './load.ts'

await run(async () => {
  const args = process.argv.slice(2)
  const flags = args.filter((arg) => arg.startsWith('--'))
  const [a, b] = args.filter((arg) => !arg.startsWith('--'))
  const unknown = flags.find((flag) => !['--full', '--short'].includes(flag))
  if (unknown) throw new Error(`Нет ключа ${unknown}. Есть: --full (все изменения), --short (сводка)`)
  if (!a || !b) throw new Error('Нужны два патча: bun run diff v001 v002')
  const mode = flags.includes('--full') ? 'full' : flags.includes('--short') ? 'short' : undefined
  console.log(diff(await loadValid(a), await loadValid(b), { mode }))
})
