import * as z from 'zod'

import { Id, ParamPath, unknownType } from './primitives.ts'
import { modulatorTypes } from '../types/modulators/index.js'
import type { ModulatorDescriptor } from '../types/define.ts'

// Модуляторы: схема каждого типа берётся из его описания
// (src/types/modulators/*: fields — поля спецификации, params — модулируемые).

const Base = {
  id: Id,
  // Подпись на стене
  name: z.string().optional(),
  // Что он делает или куда подключён — мелкая подпись на плитке
  label: z.string().optional()
}

const descriptors = Object.values(modulatorTypes) as ModulatorDescriptor[]

const variants = descriptors.map((descriptor) =>
  z.strictObject({ ...Base, type: z.literal(descriptor.type), ...descriptor.fields })
)

export const MODULATOR_TYPES = descriptors.map((descriptor) => descriptor.type)

export const Modulator = z.discriminatedUnion('type', variants as unknown as [z.ZodObject, ...z.ZodObject[]], {
  error: unknownType('модулятора', MODULATOR_TYPES)
})

// Модулируемые параметры каждого типа (0…1) — на них можно подать связь
export const MODULATOR_PARAMS: Record<string, string[]> = Object.fromEntries(
  descriptors.map((descriptor) => [descriptor.type, Object.keys(descriptor.params)])
)

// Связь: модулятор → параметр модулятора или голоса.
// bi (по умолчанию): ±amount; uni: 0…amount
export const Route = z.strictObject({
  from: Id,
  to: ParamPath,
  amount: z.number().min(-1).max(1),
  mode: z.enum(['bi', 'uni']).optional()
})
