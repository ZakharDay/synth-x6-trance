// Справочник типов и JSON Schema патча: bun run catalog
import './silent.ts'

import { catalog, patchJsonSchema } from '../src/tools/catalog.ts'
import { run } from './load.ts'

await run(async () => {
  await Bun.write('docs/catalog.md', catalog())
  await Bun.write('docs/patch.schema.json', `${JSON.stringify(patchJsonSchema(), null, 2)}\n`)
  console.log('docs/catalog.md, docs/patch.schema.json — обновлены')
})
