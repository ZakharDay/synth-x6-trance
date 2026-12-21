// Проверка патчей без браузера: bun run validate [файл…]
// Без аргументов — все патчи из src/patches/index.ts. Патчи старого формата
// проверяются после перевода в текущий.
// Код выхода 1, если есть ошибки (удобно для агентов и CI).

import path from 'node:path'

// Схема знает типы голосов, а голоса подключают Tone.js — без его баннера
;(globalThis as any).TONE_SILENCE_LOGGING = true
const { validatePatch, formatIssue } = await import('../src/schema/validate.ts')

type Entry = { name: string; patch: unknown }

async function load(files: string[]): Promise<Entry[]> {
  if (files.length) {
    return Promise.all(
      files.map(async (file) => ({ name: file, patch: (await import(path.resolve(file))).default }))
    )
  }
  const { patches } = await import('../src/patches/index.ts')
  return patches.map((patch: any) => ({ name: patch?.meta?.id ?? '?', patch }))
}

const entries = await load(process.argv.slice(2))
let failed = false

for (const { name, patch } of entries) {
  const { errors, warnings, migratedFrom } = validatePatch(patch)
  const status = errors.length ? 'ошибки' : 'ок'
  console.log(`${name}: ${status}${errors.length ? ` (${errors.length})` : ''}${warnings.length ? `, предупреждений ${warnings.length}` : ''}${migratedFrom ? `, переведён из формата ${migratedFrom}` : ''}`)
  errors.forEach((issue) => console.log(`  ✗ ${formatIssue(issue)}`))
  warnings.forEach((issue) => console.log(`  ! ${formatIssue(issue)}`))
  if (errors.length) failed = true
}

process.exit(failed ? 1 : 0)
