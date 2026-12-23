import * as z from 'zod'

import { SCALES } from '../engine/music.ts'
import { Patch, PATCH_FORMAT } from '../schema/patch.ts'
import { effectTypes } from '../types/effects/index.ts'
import { modulatorTypes } from '../types/modulators/index.ts'
import { voiceTypes } from '../types/voices/index.ts'
import type { ParamSpec } from '../types/define.ts'
import { num } from './words.ts'

// Справочник деталей системы: из тех же описаний типов, по которым
// работают проверка и звук, поэтому он не расходится с кодом.

type JsonSchema = { type?: string; enum?: unknown[]; const?: unknown; anyOf?: JsonSchema[]; items?: JsonSchema; prefixItems?: JsonSchema[]; minimum?: number; maximum?: number; exclusiveMinimum?: number }

export function patchJsonSchema(): object {
  return { title: `web-synth-system: патч, формат ${PATCH_FORMAT}`, ...z.toJSONSchema(Patch, { io: 'input' }) }
}

export function catalog(): string {
  return [
    '# Справочник типов',
    '',
    '_Файл создаёт `bun run catalog` из описаний типов в `src/types/`. Руками не править._',
    '',
    'Как из этих деталей собрать патч — [руководство](patch-guide.md). Полная схема патча — [patch.schema.json](patch.schema.json).',
    '',
    'Кривая «эксп.» значит, что связь двигает параметр в разы (частоты, времена), «лин.» — на равные шаги. Сила связи `amount` — доля всего хода от «мин» до «макс».',
    '',
    `Лады: ${Object.entries(SCALES)
      .map(([name, degrees]) => `\`${name}\` (${degrees.join(' ')})`)
      .join(', ')} — полутоны от тоники.`,
    '',
    '## Голоса',
    '',
    '`voices.<id>: { name, type, channel, params }`. Все параметры модулируются: `<id>.<параметр>`.',
    ...Object.values(voiceTypes).flatMap((type) => [
      '',
      `### ${type.type}`,
      '',
      type.describe,
      ...(type.capabilities?.lanes ? ['', `Дорожки: ${type.capabilities.lanes.map((lane) => `\`<id>.${lane}\``).join(', ')}.`] : []),
      ...(type.capabilities?.continuous ? ['', 'Звучит постоянно, паттерн не нужен: где он слышен, решают слои дирижёра.'] : []),
      '',
      ...params(type.params)
    ]),
    '',
    '## Модуляторы',
    '',
    '`modulators: [{ id, type, …поля }]`. Выход любого модулятора — 0…1.',
    ...Object.values(modulatorTypes).flatMap((type) => [
      '',
      `### ${type.type}`,
      '',
      type.describe,
      '',
      ...fields(type.fields),
      ...(Object.keys(type.params).length
        ? ['', `Можно модулировать: ${Object.entries(type.params).map(([name, param]) => `\`<id>.${name}\` — ${lower(param.describe ?? name)} (по умолчанию ${num(param.default)})`).join('; ')}.`]
        : [])
    ]),
    '',
    '## Эффекты',
    '',
    'Звенья цепочек `chain` у возвратов, шин и мастера: `{ type, id?, …настройки и параметры }`. Модулируются параметры возвратов: `<возврат>.<параметр>`, а у звена с `id` — `<возврат>.<id><Параметр>` (`delay.lpFrequency`). У каждого возврата есть ещё `<возврат>.level` (0…1, 0.5 — громкость из патча).',
    ...Object.values(effectTypes).flatMap((type) => [
      '',
      `### ${type.type}`,
      '',
      type.describe,
      '',
      ...(type.options ? [...fields(type.options), ''] : []),
      ...params(type.params)
    ]),
    ''
  ].join('\n')
}

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)
const cell = (text: string) => text.replaceAll('|', '\\|')

function params(specs: Record<string, ParamSpec>): string[] {
  return [
    '| Параметр | Мин | Макс | По умолчанию | Кривая | Что это |',
    '|---|---|---|---|---|---|',
    ...Object.entries(specs).map(
      ([name, spec]) => `| \`${name}\` | ${num(spec.min)} | ${num(spec.max)} | ${num(spec.default)} | ${spec.curve === 'exp' ? 'эксп.' : 'лин.'} | ${cell(spec.describe ?? '')} |`
    )
  ]
}

function fields(shape: z.ZodRawShape): string[] {
  const { properties = {}, required = [] } = z.toJSONSchema(z.object(shape), { io: 'input' }) as { properties?: Record<string, JsonSchema>; required?: string[] }
  return [
    '| Поле | Значение | Обязательно |',
    '|---|---|---|',
    ...Object.entries(properties).map(([name, schema]) => `| \`${name}\` | ${cell(values(schema))} | ${required.includes(name) ? 'да' : 'нет'} |`)
  ]
}

// Допустимые значения поля словами
function values(schema: JsonSchema): string {
  if (schema.const !== undefined) return `\`${JSON.stringify(schema.const)}\``
  if (schema.enum) return schema.enum.map((value) => `\`${value}\``).join(', ')
  if (schema.anyOf) return schema.anyOf.map(values).join(' или ')
  if (schema.prefixItems) return `[${schema.prefixItems.map(values).join(', ')}]`
  if (schema.type === 'array') return `список: ${values(schema.items ?? {})}`
  if (schema.type === 'number' || schema.type === 'integer') {
    // Zod ограничивает целые безопасным диапазоном JS — это не настоящие пределы
    const limit = (value?: number) => (value === undefined || Math.abs(value) >= Number.MAX_SAFE_INTEGER ? undefined : value)
    const [min, max, above] = [limit(schema.minimum), limit(schema.maximum), limit(schema.exclusiveMinimum)]
    const kind = schema.type === 'integer' ? 'целое' : 'число'
    if (min !== undefined && max !== undefined) return `${kind} ${min}…${max}`
    if (above !== undefined) return `${kind} больше ${above}`
    return kind
  }
  return schema.type === 'string' ? 'строка' : (schema.type ?? 'любое')
}
