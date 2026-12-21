import * as z from 'zod'

import { Id, NoteName, Db, Pan, Unit, unknownType } from './primitives.ts'
import { voiceTypes } from '../types/voices/index.js'
import type { VoiceDescriptor, ParamSpec } from '../types/define.ts'

// Звук: голоса, триггеры, микшер.

// Типы голосов — из библиотеки (src/types/voices): у каждого свои параметры
// с диапазонами и свойства (дорожки, постоянный звук)
const descriptors = Object.values(voiceTypes) as VoiceDescriptor[]

export const VOICE_TYPES = descriptors.map((descriptor) => descriptor.type)

// Параметры каждого типа голоса — для сквозных проверок
export const VOICE_PARAMS: Record<string, Record<string, ParamSpec>> = Object.fromEntries(
  descriptors.map((descriptor) => [descriptor.type, descriptor.params])
)

// Дорожки внутри голоса (у хэтов — closed / open)
export const VOICE_LANES: Record<string, string[]> = Object.fromEntries(
  descriptors.map((descriptor) => [descriptor.type, descriptor.capabilities?.lanes ?? []])
)

export const Channel = z.strictObject({
  // Шина микшера
  bus: Id,
  volume: Db.optional(),
  pan: Pan.optional(),
  // Уровни отправки в эффекты, дБ: { delay: -12, reverb: -10 }
  sends: z.record(Id, Db).optional()
})

// Голос: схема параметров — из описания типа. Значения проверяются по
// диапазонам; лишние имена не отбрасываются, а ловятся сквозной проверкой
// (там подсказка «может, cutoff?»)
const voiceVariants = descriptors.map((descriptor) =>
  z.strictObject({
    name: z.string(),
    type: z.literal(descriptor.type),
    channel: Channel,
    // Авторские значения параметров в реальных единицах (Гц, с, доли)
    params: z
      .looseObject(
        Object.fromEntries(
          Object.entries(descriptor.params).map(([name, param]) => [name, z.number().min(param.min).max(param.max).optional()])
        )
      )
      .optional(),
    // Можно запустить кнопкой в отладке; объект — параметры события
    manual: z.union([z.boolean(), z.record(z.string(), z.number())]).optional()
  })
)

export const Voice = z.discriminatedUnion('type', voiceVariants as unknown as [z.ZodObject, ...z.ZodObject[]], {
  error: unknownType('голоса', VOICE_TYPES)
})

// Триггер: событие модулятора запускает голос.
// note — значение source, квантованное в лад патча в диапазоне [low, high]
export const Trigger = z.strictObject({
  from: Id,
  to: Id,
  velocity: Unit.optional(),
  note: z
    .strictObject({
      source: Id,
      low: NoteName,
      high: NoteName
    })
    .optional()
})

const Delay = z.strictObject({
  // Время в нотации Tone: '8n.', '16n'
  time: z.string(),
  feedback: z.number().min(0).max(0.95),
  highpass: z.number().positive(),
  lowpass: z.number().positive(),
  volume: Db
})

const Reverb = z.strictObject({
  roomSize: Unit,
  dampening: z.number().positive(),
  volume: Db
})

export const Mix = z.strictObject({
  buses: z.record(Id, z.strictObject({ volume: Db.optional() })),
  // Send-эффекты (пока ровно эти два; этап 3 — любые цепочки эффектов)
  sends: z
    .strictObject({
      delay: Delay.optional(),
      reverb: Reverb.optional()
    })
    .optional(),
  // Авторские значения модулируемых параметров эффектов ('send.*')
  sendParams: z.record(z.string(), z.number()).optional(),
  // Шины, которые приседают от удара голоса-источника
  sidechain: z
    .strictObject({
      source: Id,
      buses: z.array(Id).min(1),
      depth: Unit,
      release: z.number().positive()
    })
    .optional(),
  master: z
    .strictObject({
      volume: Db.optional(),
      compressor: z
        .strictObject({
          threshold: Db,
          ratio: z.number().min(1),
          attack: z.number().positive(),
          release: z.number().positive(),
          knee: z.number().min(0)
        })
        .partial()
        .optional(),
      // Порог лимитера, дБ
      limiter: Db.optional()
    })
    .optional()
})

export const Engine = z.strictObject({
  // Управляющая частота в нотации Tone ('64n')
  controlRate: z.string().optional()
})

