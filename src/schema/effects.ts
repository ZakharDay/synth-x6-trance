import * as z from 'zod'

import { Id, unknownType } from './primitives.ts'
import { effectTypes } from '../types/effects/index.js'
import type { EffectDescriptor } from '../types/define.ts'

// Звено цепочки эффектов: { type, id?, …настройки и параметры }.
// Схема каждого типа — из его описания (src/types/effects).

const descriptors = Object.values(effectTypes) as EffectDescriptor[]

export const EFFECT_TYPES = descriptors.map((descriptor) => descriptor.type)

const variants = descriptors.map((descriptor) =>
  z.strictObject({
    type: z.literal(descriptor.type),
    // Имя звена: нужно, если в цепочке два параметра с одним именем
    // (два фильтра) — тогда параметр снаружи называется id + Param
    id: Id.optional(),
    ...descriptor.options,
    ...Object.fromEntries(
      Object.entries(descriptor.params).map(([name, param]) => [name, z.number().min(param.min).max(param.max).optional()])
    )
  })
)

export const Effect = z.discriminatedUnion('type', variants as unknown as [z.ZodObject, ...z.ZodObject[]], {
  error: unknownType('эффекта', EFFECT_TYPES)
})

export const EFFECT_PARAMS: Record<string, string[]> = Object.fromEntries(
  descriptors.map((descriptor) => [descriptor.type, Object.keys(descriptor.params)])
)
