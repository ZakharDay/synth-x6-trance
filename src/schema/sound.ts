import * as z from 'zod'

import { Id, NoteName, Db, Pan, Unit, unknownType } from './primitives.ts'
import { Effect } from './effects.ts'
import { voiceTypes, type VoiceTypes } from '../types/voices/index.ts'
import type { VoiceDescriptor, ParamSpec } from '../types/define.ts'

// Звук: голоса, триггеры, микшер.

// Типы голосов — из библиотеки (src/types/voices): у каждого свои параметры
// с диапазонами и свойства (дорожки, постоянный звук)
const descriptors: VoiceDescriptor[] = Object.values(voiceTypes)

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

// Голос в патче. Имена параметров зависят от типа, поэтому здесь — запись
export type VoiceSpec = {
  name: string
  type: string
  channel: z.output<typeof Channel>
  params?: Record<string, number>
  manual?: boolean | Record<string, number>
  ui?: { knobs?: string[]; rows?: number[] }
}

// Запись голоса в патче: параметры и ручки именно этого типа
type VoiceInputOf<D> = D extends { type: infer T extends string; params: infer Params }
  ? Omit<VoiceSpec, 'type' | 'params' | 'ui'> & {
      type: T
      params?: { [P in keyof Params]?: number }
      ui?: { knobs?: (keyof Params)[]; rows?: number[] }
    }
  : never
export type VoiceInput = VoiceInputOf<VoiceTypes>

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
    manual: z.union([z.boolean(), z.record(z.string(), z.number())]).optional(),
    // Подсказки стене вместо тех, что в описании типа: ручки на плитке
    // (до двух параметров) и строки высоты в секвенсоре (сдвиг в полутонах)
    ui: z
      .strictObject({
        knobs: z.array(z.string()).max(2).optional(),
        rows: z.array(z.number().int().min(-24).max(36)).min(1).optional()
      })
      .optional()
  })
)

export const Voice: z.ZodType<VoiceSpec, VoiceInput> = z.discriminatedUnion('type', voiceVariants as unknown as [z.ZodObject, ...z.ZodObject[]], {
  error: unknownType('голоса', VOICE_TYPES)
}) as unknown as z.ZodType<VoiceSpec, VoiceInput>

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

// Возврат эффекта: голоса отправляют в него сигнал (channel.sends)
const Return = z.strictObject({
  // Громкость возврата, дБ
  volume: Db.optional(),
  // Звенья эффектов по порядку
  chain: z.array(Effect).min(1),
  // Какие параметры показать ручками на плитке (имена снаружи цепочки)
  knobs: z.array(z.string()).max(3).optional()
})

export const Mix = z.strictObject({
  buses: z.record(Id, z.strictObject({ volume: Db.optional(), chain: z.array(Effect).optional() })),
  returns: z.record(Id, Return).optional(),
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
      // Обычно компрессор и лимитер
      chain: z.array(Effect).optional()
    })
    .optional()
})

export const Engine = z.strictObject({
  // Управляющая частота в нотации Tone ('64n')
  controlRate: z.string().optional()
})


export type ChannelSpec = z.output<typeof Channel>
export type MixSpec = z.output<typeof Mix>
