// Проверка патчей без браузера: bun run validate [v001 | файл…]
// Без аргументов — все патчи из src/patches/index.ts. Патчи старого формата
// проверяются после перевода в текущий.
// Код выхода 1, если есть ошибки (удобно для агентов и CI).
import './silent.ts'

import { formatIssue, validatePatch } from '../src/schema/validate.ts'
import { allPatches, loadPatch, run } from './load.ts'

await run(async () => {
  const names = process.argv.slice(2)
  const entries = names.length ? await Promise.all(names.map(loadPatch)) : allPatches()
  let failed = 0

  for (const { name, patch } of entries) {
    const { errors, warnings, migratedFrom } = validatePatch(patch)
    const status = errors.length ? `ошибки (${errors.length})` : 'ок'
    console.log(
      `${name}: ${status}${warnings.length ? `, предупреждений ${warnings.length}` : ''}${migratedFrom ? `, переведён из формата ${migratedFrom}` : ''}`
    )
    errors.forEach((issue) => console.log(`  ✗ ${formatIssue(issue)}`))
    warnings.forEach((issue) => console.log(`  ! ${formatIssue(issue)}`))
    if (errors.length) failed++
  }

  if (failed) process.exit(1)
})
