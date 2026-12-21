import * as z from 'zod'

import { Id, Bars, BarSpan, Db, LayerKey, NoteName, ParamPath, Range, Unit } from './primitives.ts'

// Форма: секции цикла, дирижёр, участие зрителя.

export const Phase = z.strictObject({
  id: Id,
  // Подпись секции на стене
  name: z.string(),
  // Такты цикла [начало, конец)
  bars: BarSpan,
  // Какой грув звучит
  groove: Id
})

export const Structure = z.strictObject({
  cycleBars: z.number().int().positive(),
  phraseBars: z.number().int().positive(),
  phases: z.array(Phase).min(1)
})

const Gate = z.union([z.strictObject({ above: Unit }), z.strictObject({ below: Unit })])

const ConductorPhase = z.strictObject({
  // Какие слои звучат: голос или голос.дорожка; 'hats' — все дорожки
  layers: z.array(LayerKey),
  // Сдвиг громкости голоса в секции, дБ
  levels: z.record(Id, Db).optional(),
  // Длина перехода в тактах; introFade — при первом запуске
  fade: Bars.optional(),
  introFade: Bars.optional()
})

const Build = z.strictObject({
  bars: BarSpan,
  // Шумовой подъём: на столько тактов (голос — единственный голос типа
  // riser) или { voice, bars, velocity }
  riser: z.union([Bars, z.strictObject({ voice: Id.optional(), bars: Bars, velocity: Unit.optional() })]).optional(),
  roll: z.strictObject({ voice: Id, bars: Bars }).optional(),
  // В последние доли нарастания эти слои глушатся
  mute: z.strictObject({ beats: z.number().positive(), layers: z.array(LayerKey).min(1) }).optional()
})

const Fills = z.strictObject({
  // Сбивка в конце каждой фразы длиной every тактов, на beats долей
  every: z.number().int().positive(),
  beats: z.number().positive(),
  bigEvery: z.number().int().positive().optional(),
  bigBeats: z.number().positive().optional(),
  voice: Id,
  mute: z.array(LayerKey).optional(),
  // В этих секциях сбивок нет
  skip: z.array(Id).optional(),
  // С какого места хода дроби начинается сбивка (0…1; по умолчанию 0.6 —
  // уже плотной)
  start: Unit.optional()
})

// Форма дроби: ход 0…1 от начала к концу
const Roll = z.strictObject({
  // С какого места хода какой шаг ударов, в шестнадцатых: 4 — четверти,
  // 2 — восьмые, 1 — шестнадцатые
  divisions: z.array(z.strictObject({ from: Unit, every: z.number().int().positive() })).min(1).optional(),
  // С какого места — тридцать вторые
  doubleFrom: Unit.optional(),
  // Громкость от начала к концу
  velocity: z.tuple([Unit, Unit]).optional()
})

export const Conductor = z.strictObject({
  // Тишина постоянных голосов вне их секции, дБ (по умолчанию −70)
  silence: Db.optional(),
  roll: Roll.optional(),
  energy: z
    .strictObject({
      // Модулятор, который даёт энергию цикла
      source: Id,
      // Зазор порога, чтобы слой не мигал на границе (по умолчанию 0.03)
      hysteresis: z.number().min(0).max(0.2).optional(),
      // Слой звучит, только если энергия выше / ниже порога
      gates: z.record(LayerKey, Gate).optional()
    })
    .optional(),
  phases: z.record(Id, ConductorPhase),
  builds: z.array(Build).optional(),
  fills: Fills.optional()
})

export const Participation = z.strictObject({
  // Что зритель может тянуть: 'модуль.параметр' → сдвиг внутри range, возврат за returnBars
  controls: z.record(ParamPath, z.strictObject({ range: Range, returnBars: Bars })).optional(),
  // Какие голоса зритель может запустить касанием
  events: z
    .record(
      Id,
      z.strictObject({
        cooldown: Bars,
        note: z.strictObject({ low: NoteName, high: NoteName }).optional(),
        always: z.boolean().optional()
      })
    )
    .optional()
})

export type PhaseSpec = z.output<typeof Phase>
export type StructureSpec = z.output<typeof Structure>
export type ConductorSpec = z.output<typeof Conductor>
export type GateRule = z.output<typeof Gate>
export type ParticipationSpec = z.output<typeof Participation>
