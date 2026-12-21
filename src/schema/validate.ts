import { Patch, type PatchData } from './patch.ts'
import { checkPatch, type Issue } from './check.ts'
import { migratePatch } from './migrate.ts'

// Проверка патча. Патч старого формата сначала переводится в текущий
// (migrate.ts), потом две ступени:
//   1. схема — форма и значения каждой части;
//   2. сквозные проверки — связи между частями (только если схема прошла).
// Ошибки останавливают запуск, предупреждения только показываются.

export type { Issue }

// Путь zod → путь в патче: routes[7].to, voices.acid.channel.bus
function formatPath(path: PropertyKey[]): string {
  return path
    .map((key, i) => (typeof key === 'number' ? `[${key}]` : i === 0 ? String(key) : `.${String(key)}`))
    .join('')
}

type Validation = {
  errors: Issue[]
  warnings: Issue[]
  // Готовый к запуску патч в текущем формате; null — схема не прошла
  patch: PatchData | null
  // Из какого формата переведён, null — был в текущем
  migratedFrom: number | null
}

export function validatePatch(input: unknown): Validation {
  const { patch, from: migratedFrom } = migratePatch(input)
  const parsed = Patch.safeParse(patch)

  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => ({
      path: formatPath(issue.path) || '(патч)',
      message: issue.message
    }))
    return { errors, warnings: [], patch: null, migratedFrom }
  }

  const { errors, warnings } = checkPatch(parsed.data)
  return { errors, warnings, patch: parsed.data, migratedFrom }
}

export function formatIssue(issue: Issue): string {
  return `${issue.path}: ${issue.message}`
}
