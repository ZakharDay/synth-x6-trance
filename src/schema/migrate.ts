import { PATCH_FORMAT } from './patch.ts'

// Перевод патчей старого формата в текущий, чтобы старые версии треков
// открывались. Каждый шаг переводит на один формат вперёд; патч без поля
// format считается первым. Исходный объект не меняется.
//
// Формат 1 → 2: эффекты стали цепочками. Раньше задержка, реверб, компрессор
// и лимитер были частями микшера с настройками по умолчанию в коде.

type Data = Record<string, any>

// Что звучало в формате 1, если в патче не задано
const DELAY = { time: '8n.', feedback: 0.35, highpass: 300, lowpass: 3500, volume: -6 }
const REVERB = { roomSize: 0.8, dampening: 3000, volume: -8 }
const REVERB_HIGHPASS = 250
const LIMITER = -1

// Пути модуляции эффектов: старое имя → возврат.параметр
const SEND_PATHS: Record<string, string> = {
  'send.delay': 'delay.level',
  'send.delayFeedback': 'delay.feedback',
  'send.reverb': 'reverb.level',
  'send.reverbSize': 'reverb.roomSize'
}

const renamePath = (path: string) => SEND_PATHS[path] ?? path

function returnsFromSends(sends: Data = {}): Data {
  const delay = { ...DELAY, ...sends.delay }
  const reverb = { ...REVERB, ...sends.reverb }

  return {
    delay: {
      volume: delay.volume,
      chain: [
        { type: 'filter', id: 'hp', mode: 'highpass', frequency: delay.highpass },
        { type: 'pingPongDelay', time: delay.time, feedback: delay.feedback },
        { type: 'filter', id: 'lp', mode: 'lowpass', frequency: delay.lowpass }
      ],
      knobs: ['feedback', 'lpFrequency']
    },
    reverb: {
      volume: reverb.volume,
      chain: [
        { type: 'filter', mode: 'highpass', frequency: REVERB_HIGHPASS },
        { type: 'freeverb', roomSize: reverb.roomSize, dampening: reverb.dampening }
      ],
      knobs: ['roomSize', 'dampening']
    }
  }
}

function toFormat2(patch: Data): Data {
  const { sends, master = {}, ...mix } = patch.mix ?? {}
  const { compressor, limiter, ...masterRest } = master
  const controls = patch.participation?.controls

  return {
    ...patch,
    routes: patch.routes?.map((route: Data) => ({ ...route, to: renamePath(route.to) })),
    mix: {
      ...mix,
      returns: mix.returns ?? returnsFromSends(sends),
      master: {
        ...masterRest,
        // Без настроек у компрессора те же значения по умолчанию, что были
        chain: masterRest.chain ?? [
          { type: 'compressor', ...compressor },
          { type: 'limiter', threshold: limiter ?? LIMITER }
        ]
      }
    },
    ...(controls && {
      participation: {
        ...patch.participation,
        controls: Object.fromEntries(Object.entries(controls).map(([path, control]) => [renamePath(path), control]))
      }
    })
  }
}

// Номер — из какого формата переводит шаг
const STEPS: Record<number, (patch: Data) => Data> = { 1: toFormat2 }

// from — исходный формат, если патч пришлось перевести. Незнакомый формат
// (например, новее устройства) остаётся как есть: о нём скажет схема
export function migratePatch(input: unknown): { patch: unknown; from: number | null } {
  if (!input || typeof input !== 'object') return { patch: input, from: null }

  const from = (input as Data).format ?? 1
  if (!STEPS[from]) return { patch: input, from: null }

  let patch = input as Data
  for (let format = from; format < PATCH_FORMAT; format++) {
    patch = { ...STEPS[format]!(patch), format: format + 1 }
  }
  return { patch, from }
}
