import type * as Tone from 'tone'
import type * as z from 'zod'

import type { BarClock } from '../engine/clock.ts'

// Описание типа — деталь системы, которая описывает себя сама.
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

// Событие для голоса: удар, нота или аккорд. Каждый тип берёт отсюда
// только то, что понимает
export type VoiceEvent = {
  velocity?: number
  // MIDI-нота; notes — ноты аккорда (пэд)
  note?: number
  notes?: number[]
  // Дорожка внутри голоса (хэты: closed / open)
  lane?: string
  // Длительность ноты и длина шестнадцатой, с
  duration?: number
  step?: number
  accent?: boolean
  // slide — глайд в следующую ноту, slideIn — в эту ноту въезжает предыдущая
  slide?: boolean
  slideIn?: boolean
  // Случайное значение события 0…1 (характер песни птиц)
  value?: number
  // Длина подъёма, такты
  bars?: number
}

export type VoiceContext = { channel: Tone.Channel; clock: BarClock }

// Значения параметров, которые голос читает в момент удара (затухание, глайд…)
export type VoiceState = Record<string, number>

// Что голос делает со звуком — его создаёт create()
export type VoiceInstance = {
  apply: Record<string, ApplyParam>
  trigger(time: number, event: VoiceEvent): void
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
    // Высоту ноты не слышит (бочка, хэты): карта рисует только силу удара
    unpitched?: boolean
  }
  create(context: VoiceContext): VoiceInstance
}

export function defineVoice<const T extends VoiceDescriptor>(descriptor: T): T {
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

export type ModulatorContext = { seed: number }

// Поля модулятора в патче: общие + описанные в fields его типа
export type ModulatorFields<Fields extends z.ZodRawShape> = { id: string } & z.output<z.ZodObject<Fields>>

export type ModulatorOutput = {
  // Значение и фаза, 0…1
  value: number
  phase: number
  gate?: number
  // Событие началось в этом тике (запускает голоса)
  trigger?: boolean
  // Подробности для стены: биты регистра, число ударов, скорость в Гц
  bits?: number[]
  pulses?: number
  hz?: number
  // Во сколько раз LFO сейчас быстрее своего периода
  speed?: number
}

// Расчёт модулятора — его создаёт create()
export type ModulatorInstance = {
  // От каких модуляторов он зависит
  sources?: string[]
  // params — модулируемые параметры, values — уже посчитанные модуляторы
  compute(bars: number, params: Record<string, number>, values: Record<string, number>, time: number): ModulatorOutput
  reset(): void
}

export type ModulatorDescriptor = {
  type: string
  describe: string
  view: ModulatorView
  // Форма значка фазора: имя формы или 'spec.shape' — взять из спецификации
  glyph?: string
  // Поля спецификации модулятора в патче (кроме id, name, label, type)
  fields: z.ZodRawShape
  params: Record<string, ModulatorParamSpec>
  create(spec: any, context: ModulatorContext): ModulatorInstance
}

export function defineModulator<const T extends ModulatorDescriptor>(descriptor: T): T {
  return descriptor
}

// Эффект: звено цепочки возврата, шины или мастера. Обёртка над узлом Tone.js
export type EffectInstance = {
  // Узел, через который идёт сигнал (вход и выход)
  node: Tone.ToneAudioNode
  apply: Record<string, ApplyParam>
  // Текущие значения параметров — для ручек на стене
  read: Record<string, () => number>
  // Насколько эффект сейчас поджимает сигнал, дБ (компрессор, лимитер)
  reduction?: () => number
}

// Настройки звена: параметры уже со значениями по умолчанию
export type EffectValues = Record<string, any>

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
  summary?(values: EffectValues): string
  create(spec: EffectValues): EffectInstance
}

export function defineEffect<const T extends EffectDescriptor>(descriptor: T): T {
  return descriptor
}
