import * as z from 'zod'

import { Id, unknownType } from './primitives.ts'
import { effectTypes, type EffectTypes } from '../types/effects/index.ts'
import type { EffectDescriptor } from '../types/define.ts'

// Звено цепочки эффектов: { type, id?, …настройки и параметры }.
// Схема каждого типа — из его описания (src/types/effects).

// Точную форму звена TypeScript не знает (схема собирается на лету):
// настройки и параметры типа — остальные ключи
export type EffectSpec = { type: string; id?: string; [option: string]: unknown }

// Запись звена в патче: настройки и параметры именно этого типа
type EffectInputOf<D> = D extends { type: infer T extends string; params: infer Params }
  ? { type: T; id?: string } & (D extends { options: infer Options extends z.ZodRawShape } ? z.input<z.ZodObject<Options>> : unknown) & {
        [P in keyof Params]?: number
      }
  : never
export type EffectInput = EffectInputOf<EffectTypes>

const descriptors: EffectDescriptor[] = Object.values(effectTypes)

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

export const Effect: z.ZodType<EffectSpec, EffectInput> = z.discriminatedUnion('type', variants as unknown as [z.ZodObject, ...z.ZodObject[]], {
  error: unknownType('эффекта', EFFECT_TYPES)
}) as unknown as z.ZodType<EffectSpec, EffectInput>

export const EFFECT_PARAMS: Record<string, string[]> = Object.fromEntries(
  descriptors.map((descriptor) => [descriptor.type, Object.keys(descriptor.params)])
)
