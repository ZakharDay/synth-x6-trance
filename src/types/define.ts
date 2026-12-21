import type * as z from 'zod'

// Описание типа — деталь прибора, которая описывает себя сама.
// Из описаний строятся схема патча, проверки, а позже — справочник и
// интерфейс стены. Сам звук (create) остаётся кодом типа.

// Параметр в реальных единицах (Гц, с, доли)
export type ParamSpec = {
  min: number
  max: number
  // 'exp' — для частот и времени: равные шаги ручки — равные отношения
  curve?: 'linear' | 'exp'
  // Значение по умолчанию, если в патче не задано
  default: number
  // Что это словами — для справочника и подсказок
  describe?: string
}

// Как применить значение параметра к узлам звука в момент time
export type ApplyParam = (value: number, time: number) => void

export type HitLog = { add(time: number): void; last(now: number): number }

// Что голос делает со звуком — его создаёт create()
export type VoiceInstance = {
  apply: Record<string, ApplyParam>
  trigger(time: number, event: Record<string, any>): void
  hits: HitLog
}

export type VoiceDescriptor = {
  type: string
  describe: string
  params: Record<string, ParamSpec>
  capabilities?: {
    // Дорожки внутри голоса (хэты: closed / open)
    lanes?: string[]
    // Звучит постоянно, без ударов (океан, цикады): дирижёр уводит его
    // в тишину громкостью канала, если его нет в секции
    continuous?: boolean
  }
  create(context: { channel: any; clock: any }): VoiceInstance
}

export function defineVoice<T extends VoiceDescriptor>(descriptor: T): T {
  return descriptor
}

// Модулируемый параметр модулятора: нормированный 0…1, значение по
// умолчанию берётся из поля спецификации (field) или default
export type ModulatorParamSpec = {
  field?: string
  default: number
  describe?: string
}

export type ModulatorDescriptor = {
  type: string
  describe: string
  // Поля спецификации модулятора в патче (кроме id, name, label, type)
  fields: z.ZodRawShape
  params: Record<string, ModulatorParamSpec>
  create(spec: any, context: { seed: number }): any
}

export function defineModulator<T extends ModulatorDescriptor>(descriptor: T): T {
  return descriptor
}
