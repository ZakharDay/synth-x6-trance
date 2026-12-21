import * as Tone from 'tone'
import * as z from 'zod'

import { defineEffect } from '../define.ts'

const STEREO = { channelCount: 2 }

export default defineEffect({
  type: 'filter',
  // Короткая подпись на стене
  short: 'filter',
  describe: 'Фильтр: срез низов (highpass), верхов (lowpass) или полоса (bandpass).',
  params: {
    frequency: { min: 20, max: 20000, curve: 'exp', default: 1000, describe: 'Частота среза, Гц', short: 'freq' },
    q: { min: 0.1, max: 20, curve: 'exp', default: 1, describe: 'Резонанс', short: 'q' }
  },
  options: {
    mode: z.enum(['lowpass', 'highpass', 'bandpass']),
    // Крутизна среза, дБ/окт
    rolloff: z.union([z.literal(-12), z.literal(-24), z.literal(-48)]).optional()
  },
  summary: (v) => `${v.mode === 'highpass' ? 'hp' : v.mode === 'lowpass' ? 'lp' : 'bp'} ${Math.round(v.frequency)} Гц`,
  create(spec) {
    const node = new Tone.Filter({ ...STEREO, type: spec.mode, frequency: spec.frequency, Q: spec.q, rolloff: spec.rolloff ?? -12 })
    return {
      node,
      apply: {
        frequency: (v, time) => node.frequency.linearRampToValueAtTime(v, time),
        q: (v, time) => node.Q.linearRampToValueAtTime(v, time)
      },
      read: { frequency: () => Number(node.frequency.value), q: () => node.Q.value }
    }
  }
})
