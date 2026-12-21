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
  // Короткая подпись ручки на стене (fb, size)
  short?: string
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
  // Подсказки стене: какие ручки показать на плитке, какие строки высоты
  // в секвенсоре (сдвиг от корня в полутонах, сверху вниз). Патч может
  // переопределить их у голоса (voices.<id>.ui)
  ui?: { knobs?: string[]; rows?: number[] }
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

// Как модулятор рисуется на стене:
//   phasor — круг с фазой и формой волны (glyph — форма из shapes или поле spec)
//   hold   — фазор со ступенькой и подписью, что он выбирает (S&H)
//   bits   — биты регистра (Turing)
//   ring   — круг шагов (евклидов ритм)
//   dice   — грань кубика, вспыхивает на событии
export type ModulatorView = 'phasor' | 'hold' | 'bits' | 'ring' | 'dice'

export type ModulatorDescriptor = {
  type: string
  describe: string
  view: ModulatorView
  // Форма значка фазора: имя формы или 'spec.shape' — взять из спецификации
  glyph?: string
  // Поля спецификации модулятора в патче (кроме id, name, label, type)
  fields: z.ZodRawShape
  params: Record<string, ModulatorParamSpec>
  create(spec: any, context: { seed: number }): any
}

export function defineModulator<T extends ModulatorDescriptor>(descriptor: T): T {
  return descriptor
}

// Эффект: звено цепочки возврата, шины или мастера. Обёртка над узлом Tone.js
export type EffectInstance = {
  // Узел, через который идёт сигнал (вход и выход)
  node: any
  apply: Record<string, ApplyParam>
  // Текущие значения параметров — для ручек на стене
  read: Record<string, () => number>
  // Насколько эффект сейчас поджимает сигнал, дБ (компрессор, лимитер)
  reduction?: () => number
}

export type EffectDescriptor = {
  type: string
  // Короткая подпись на стене (comp, limit)
  short?: string
  describe: string
  // Модулируемые параметры в реальных единицах
  params: Record<string, ParamSpec>
  // Немодулируемые настройки (вид фильтра, время задержки нотой)
  options?: z.ZodRawShape
  // Короткая сводка настроек для плитки: «3/16 · fb 0.38»
  summary?(values: Record<string, any>): string
  create(spec: Record<string, any>): EffectInstance
}

export function defineEffect<T extends EffectDescriptor>(descriptor: T): T {
  return descriptor
}
