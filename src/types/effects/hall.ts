import * as Tone from 'tone'
import * as z from 'zod'

import { defineEffect } from '../define.ts'

// Гладкий зал: свёртка с синтезированным откликом — шумом, который гаснет и
// темнеет. У Freeverb на каждое ухо всего четыре гребёнки, и короткий шумный
// удар распадается в нём на отдельные повторы — треск. Здесь дробиться нечему.

const ATTACK = 0.015
const TAU = 2 * Math.PI

// Шум с зерном: зал одинаков при каждом запуске
function noiseFrom(seed: number) {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2147483648 - 1
  }
}

// Один канал отклика: decay — время, за которое хвост падает на 60 дБ
function impulse(seed: number, decay: number, sampleRate: number): Float32Array {
  const random = noiseFrom(seed)
  const samples = new Float32Array(Math.ceil(decay * sampleRate))
  let low = 0

  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate
    // Срез сползает с 5 кГц к 600 Гц: верха в зале гаснут первыми
    const keep = Math.exp((-TAU * (600 + 4400 * Math.exp((-4 * time) / decay))) / sampleRate)
    low = random() * (1 - keep) + low * keep
    samples[i] = low * Math.min(1, time / ATTACK) * 10 ** ((-3 * time) / decay)
  }

  return samples
}

export default defineEffect({
  type: 'hall',
  // Короткая подпись на стене
  short: 'hall',
  describe: 'Гладкий зал: свёртка с синтезированным откликом. В отличие от freeverb не трещит на коротких шумных ударах (малый, хэты). Яркость хвоста — фильтром lowpass следом.',
  params: {},
  options: {
    // Длина хвоста, с. На ходу не меняется: отклик считается один раз
    decay: z.number().min(0.3).max(8)
  },
  summary: (v) => `hall ${v.decay} с`,
  create(spec) {
    const { sampleRate } = Tone.getContext()
    const response = Tone.ToneAudioBuffer.fromArray([impulse(11, spec.decay, sampleRate), impulse(29, spec.decay, sampleRate)])
    const node = new Tone.Convolver({ url: response })
    return { node, apply: {}, read: {} }
  }
})
