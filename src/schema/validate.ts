import { Patch, type PatchData } from './patch.ts'
import { checkPatch, type Issue } from './check.ts'

// Проверка патча в две ступени:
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

export function validatePatch(patch: unknown): { errors: Issue[]; warnings: Issue[]; patch: PatchData | null } {
  const parsed = Patch.safeParse(patch)

  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => ({
      path: formatPath(issue.path) || '(патч)',
      message: issue.message
    }))
    return { errors, warnings: [], patch: null }
  }

  const { errors, warnings } = checkPatch(parsed.data)
  return { errors, warnings, patch: parsed.data }
}

export function formatIssue(issue: Issue): string {
  return `${issue.path}: ${issue.message}`
}
