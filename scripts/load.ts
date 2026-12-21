import path from 'node:path'

import { patches } from '../src/patches/index.ts'
import { formatIssue, validatePatch } from '../src/schema/validate.ts'
import type { PatchData } from '../src/schema/patch.ts'

export type Entry = { name: string; patch: unknown }

// Патч по id (v001) или по файлу
export async function loadPatch(name: string): Promise<Entry> {
  const known = patches.find((patch) => patch.meta.id === name)
  if (known) return { name, patch: known }
  if (/^v\d+$/.test(name)) throw new Error(`нет патча ${name}. Есть: ${patches.map((patch) => patch.meta.id).join(', ')}`)
  return { name, patch: (await import(path.resolve(name))).default }
}

export const allPatches = (): Entry[] => patches.map((patch) => ({ name: patch.meta?.id ?? '?', patch }))

// Патч, готовый к прогону: проверен и в текущем формате
export async function loadValid(name: string): Promise<PatchData> {
  const { errors, patch } = validatePatch((await loadPatch(name)).patch)
  if (!patch || errors.length) {
    throw new Error(`${name} не проходит проверку (bun run validate ${name}):\n${errors.map((issue) => `  ✗ ${formatIssue(issue)}`).join('\n')}`)
  }
  return patch
}

// Запуск команды: ошибка — одной строкой, без стека
export async function run(command: () => Promise<void> | void) {
  try {
    await command()
    process.exit(0)
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}
