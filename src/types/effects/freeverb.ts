import * as Tone from 'tone'

import { defineEffect } from '../define.ts'

export default defineEffect({
  type: 'freeverb',
  // Короткая подпись на стене
  short: 'reverb',
  describe: 'Реверб Freeverb: размер комнаты и демпфирование верхов в хвосте.',
  params: {
    roomSize: { min: 0.5, max: 0.97, default: 0.8, describe: 'Размер комнаты', short: 'size' },
    dampening: { min: 500, max: 12000, curve: 'exp', default: 3000, describe: 'Демпфирование: выше — ярче хвост, Гц', short: 'damp' }
  },
  summary: (v) => `size ${Number(v.roomSize).toFixed(2)}`,
  create(spec) {
    const node = new Tone.Freeverb({ roomSize: spec.roomSize, dampening: spec.dampening, wet: 1 })
    return {
      node,
      apply: {
        roomSize: (v, time) => node.roomSize.linearRampToValueAtTime(v, time),
        // Демпфирование в Freeverb — не сигнал, а свойство
        dampening: (v) => (node.dampening = v)
      },
      read: { roomSize: () => node.roomSize.value, dampening: () => Number(node.dampening) }
    }
  }
})
