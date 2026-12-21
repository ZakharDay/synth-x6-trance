import * as z from 'zod'

import { Id, ParamPath, unknownType } from './primitives.ts'
import { modulatorTypes, type ModulatorTypes } from '../types/modulators/index.ts'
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

// Поля типа (period, sources, hz…) TypeScript не знает: схема собирается
// из описаний на лету
export type ModulatorSpec = {
  id: string
  type: string
  name?: string
  label?: string
  // Нужны сквозным проверкам: у S&H и аудио-LFO
  sources?: string[]
  hz?: [number, number]
  [field: string]: unknown
}

// Запись модулятора в патче: поля именно этого типа
type ModulatorInputOf<D> = D extends { type: infer T extends string; fields: infer Fields extends z.ZodRawShape }
  ? { id: string; type: T; name?: string; label?: string } & z.input<z.ZodObject<Fields>>
  : never
export type ModulatorInput = ModulatorInputOf<ModulatorTypes>

const descriptors: ModulatorDescriptor[] = Object.values(modulatorTypes)

const variants = descriptors.map((descriptor) =>
  z.strictObject({ ...Base, type: z.literal(descriptor.type), ...descriptor.fields })
)

export const MODULATOR_TYPES = descriptors.map((descriptor) => descriptor.type)

export const Modulator: z.ZodType<ModulatorSpec, ModulatorInput> = z.discriminatedUnion('type', variants as unknown as [z.ZodObject, ...z.ZodObject[]], {
  error: unknownType('модулятора', MODULATOR_TYPES)
}) as unknown as z.ZodType<ModulatorSpec, ModulatorInput>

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

export type RouteSpec = z.output<typeof Route>
