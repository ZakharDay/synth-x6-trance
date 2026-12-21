import * as z from 'zod'

import { Id, PitchClass, ScaleName } from './primitives.ts'
import { Modulator, Route } from './modulators.ts'
import { Voice, Trigger, Mix, Engine } from './sound.ts'
import { Groove } from './grooves.ts'
import { Structure, Conductor, Participation } from './form.ts'
import { Layout } from './layout.ts'

// Схема патча целиком. Патч — партитура: только данные, без функций.
// Музыка и интерфейс устройства собираются из него (docs/plan.md).

// Текущая версия формата патча. Меняется, когда меняется сама схема;
// старые патчи переводятся в новый формат (этап 5)
export const PATCH_FORMAT = 1

export const Meta = z.strictObject({
  // Версия трека: v001, v002…
  id: z.string().regex(/^v\d{3}$/, 'id патча вида v001'),
  name: z.string(),
  title: z.string(),
  bpm: z.number().min(40).max(300),
  // Тоника
  root: PitchClass,
  // Лад квантайзера (ноты птиц, дерева, событий зрителя)
  scale: ScaleName,
  // Лад ступеней мелодий, аккордов и арпеджио
  harmonyScale: ScaleName.optional(),
  // Зерно случайности: одно и то же зерно — одна и та же музыка
  seed: z.number().int().optional()
})

export const Patch = z.strictObject({
  format: z.literal(PATCH_FORMAT).optional(),
  meta: Meta,
  engine: Engine.optional(),
  structure: Structure,
  modulators: z.array(Modulator),
  routes: z.array(Route),
  triggers: z.array(Trigger).optional(),
  voices: z.record(Id, Voice),
  grooves: z.record(Id, Groove),
  mix: Mix,
  conductor: Conductor.optional(),
  participation: Participation.optional(),
  layout: Layout,
  // Интерфейс: подписи стены поверх значений по умолчанию (src/ui/labels.ts),
  // частично, по тем же ключам — например, на другом языке
  ui: z
    .strictObject({
      labels: z.record(z.string(), z.unknown()).optional()
    })
    .optional()
})

export type PatchInput = z.input<typeof Patch>
export type PatchData = z.output<typeof Patch>

// Обёртка для файлов патча: даёт автодополнение и подсказки в редакторе.
// Сам патч остаётся обычным объектом
export function definePatch<T extends PatchInput>(patch: T): T {
  return patch
}
