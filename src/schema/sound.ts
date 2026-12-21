import * as z from 'zod'

import { Id, NoteName, Db, Pan, Unit } from './primitives.ts'

// Звук: голоса, триггеры, микшер.

// Типы голосов, которые есть в библиотеке (src/engine/voices).
// На этапе 2 список и параметры каждого типа придут из описаний типов
export const VOICE_TYPES = [
  'kick',
  'bass',
  'hats',
  'tick',
  'clap',
  'ocean',
  'cicadas',
  'birds',
  'wood',
  'acid',
  'arp',
  'lead',
  'pad',
  'riser',
  'zap',
  'snare'
] as const

// Дорожки внутри голоса (пока только у хэтов)
export const VOICE_LANES: Partial<Record<(typeof VOICE_TYPES)[number], string[]>> = {
  hats: ['closed', 'open']
}

export const Channel = z.strictObject({
  // Шина микшера
  bus: Id,
  volume: Db.optional(),
  pan: Pan.optional(),
  // Уровни отправки в эффекты, дБ: { delay: -12, reverb: -10 }
  sends: z.record(Id, Db).optional()
})

export const Voice = z.strictObject({
  name: z.string(),
  type: z.enum(VOICE_TYPES),
  channel: Channel,
  // Авторские значения параметров в реальных единицах (Гц, с, доли).
  // Какие параметры есть у типа и их диапазоны — этап 2
  params: z.record(z.string(), z.number()).optional(),
  // Можно запустить кнопкой в отладке; объект — параметры события
  manual: z.union([z.boolean(), z.record(z.string(), z.number())]).optional()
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

