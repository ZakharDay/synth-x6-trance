import * as Tone from 'tone'

import { defineEffect } from '../define.ts'

export default defineEffect({
  type: 'limiter',
  // Короткая подпись на стене
  short: 'limit',
  describe: 'Лимитер: не пускает сигнал выше порога, ловит пики.',
  params: {
    threshold: { min: -30, max: 0, default: -1, describe: 'Порог, дБ', short: 'thr' }
  },
  summary: (v) => `${v.threshold} dB`,
  create(spec) {
    const node = new Tone.Limiter(spec.threshold)
    return {
      node,
      apply: { threshold: (v, time) => node.threshold.linearRampToValueAtTime(v, time) },
      read: { threshold: () => node.threshold.value },
      reduction: () => node.reduction
    }
  }
})
