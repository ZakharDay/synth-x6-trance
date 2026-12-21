import * as Tone from 'tone'

import { defineEffect } from '../define.ts'

export default defineEffect({
  type: 'compressor',
  // Короткая подпись на стене
  short: 'comp',
  describe: 'Компрессор: поджимает громкие места выше порога в ratio раз.',
  params: {
    threshold: { min: -60, max: 0, default: -14, describe: 'Порог, дБ', short: 'thr' },
    ratio: { min: 1, max: 20, curve: 'exp', default: 2.5, describe: 'Во сколько раз поджимает', short: 'ratio' },
    attack: { min: 0.001, max: 1, curve: 'exp', default: 0.01, describe: 'Атака, с', short: 'att' },
    release: { min: 0.01, max: 1, curve: 'exp', default: 0.15, describe: 'Отпускание, с', short: 'rel' },
    knee: { min: 0, max: 40, default: 6, describe: 'Мягкость колена, дБ', short: 'knee' }
  },
  summary: (v) => `${v.threshold} dB · ${v.ratio}:1 · ${Math.round(v.attack * 1000)}/${Math.round(v.release * 1000)} ms`,
  create(spec) {
    const node = new Tone.Compressor({
      threshold: spec.threshold,
      ratio: spec.ratio,
      attack: spec.attack,
      release: spec.release,
      knee: spec.knee
    })
    return {
      node,
      apply: {
        threshold: (v, time) => node.threshold.linearRampToValueAtTime(v, time),
        ratio: (v, time) => node.ratio.linearRampToValueAtTime(v, time),
        attack: (v, time) => node.attack.linearRampToValueAtTime(v, time),
        release: (v, time) => node.release.linearRampToValueAtTime(v, time),
        knee: (v, time) => node.knee.linearRampToValueAtTime(v, time)
      },
      read: {
        threshold: () => node.threshold.value,
        ratio: () => node.ratio.value,
        attack: () => Number(node.attack.value),
        release: () => Number(node.release.value),
        knee: () => node.knee.value
      },
      reduction: () => node.reduction
    }
  }
})
