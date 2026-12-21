import * as Tone from 'tone'
import * as z from 'zod'

import { defineEffect } from '../define.ts'

export default defineEffect({
  type: 'pingPongDelay',
  // Короткая подпись на стене
  short: 'delay',
  describe: 'Пинг-понг задержка: повторы чередуются слева и справа и затухают по обратной связи.',
  params: {
    feedback: { min: 0, max: 0.8, default: 0.35, describe: 'Обратная связь: сколько повторов', short: 'fb' }
  },
  options: {
    // Время повтора нотой Tone ('8n.' — пунктирная восьмая, 3/16) или в секундах
    time: z.union([z.string(), z.number().positive()])
  },
  summary: (v) => `${v.time === '8n.' ? '3/16' : v.time} · fb ${Number(v.feedback).toFixed(2)}`,
  create(spec) {
    const node = new Tone.PingPongDelay({ delayTime: spec.time, feedback: spec.feedback, wet: 1 })
    return {
      node,
      apply: { feedback: (v, time) => node.feedback.linearRampToValueAtTime(v, time) },
      read: { feedback: () => node.feedback.value }
    }
  }
})
