// Осмотр патча без звука: bun run inspect [v001 | файл] [--notes голос] [--section секция] [--seed число]
import './silent.ts'

import { parseArgs } from 'node:util'

import { inspect } from '../src/tools/inspect.ts'
import { allPatches, loadValid, run } from './load.ts'

await run(async () => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { notes: { type: 'string' }, section: { type: 'string' }, seed: { type: 'string' } }
  })
  const patch = await loadValid(positionals[0] ?? allPatches().at(-1)!.name)
  console.log(inspect(patch, { ...values, seed: values.seed === undefined ? undefined : Number(values.seed) }))
})
