import * as Tone from 'tone'

import { percussive, createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Птицы: короткие FM-чирпы со скольжением высоты.
// Нота приходит из квантайзера (в ладу), а значение события (0…1) решает
// характер песни: сколько чирпов, вверх или вниз, где в стерео.

function createBirds({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const carrier = new Tone.Oscillator({ type: 'sine', frequency: 2000 }).start()
  const modulator = new Tone.Oscillator({ type: 'sine', frequency: 4000 }).start()
  const index = new Tone.Gain(0)
  const amp = new Tone.Gain(0)
  const panner = new Tone.Panner(0)

  modulator.chain(index, carrier.frequency)
  carrier.chain(amp, panner, channel)

  const hits = createHitLog()

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    glide: (v) => (state.glide = v),
    decay: (v) => (state.decay = v),
    spacing: (v) => (state.spacing = v),
    brightness: (v) => (state.brightness = v),
    chirps: (v) => (state.chirps = v),
    spread: (v) => (state.spread = v)
  }

  function trigger(time: number, { velocity = 1, note = 60, value = 0.5 }: VoiceEvent) {
    const frequency = Tone.Frequency(note, 'midi').toFrequency()

    // Из одного значения достаём несколько независимых решений
    const count = 1 + Math.floor(((value * 7.31) % 1) * Math.round(state.chirps))
    const rising = (value * 13.7) % 1 > 0.5
    const pan = ((value * 3.17) % 1) * 2 - 1

    panner.pan.setValueAtTime(pan * state.spread, time)

    for (let i = 0; i < count; i++) {
      const t = time + i * state.spacing
      const from = rising ? frequency / state.glide : frequency * state.glide
      const peak = velocity * (1 - i * 0.12)

      carrier.frequency.setValueAtTime(from, t)
      carrier.frequency.exponentialRampToValueAtTime(frequency, t + state.decay * 0.8)
      modulator.frequency.setValueAtTime(from * 2, t)
      modulator.frequency.exponentialRampToValueAtTime(frequency * 2, t + state.decay * 0.8)

      index.gain.setValueAtTime(frequency * state.brightness, t)
      index.gain.exponentialRampToValueAtTime(1, t + state.decay)

      percussive(amp.gain, t, { peak, attack: 0.006, decay: state.decay })
    }

    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'birds',
  describe: 'Птицы: короткие FM-чирпы со скольжением высоты. Нота приходит из квантайзера (в ладу), а значение события (0…1) решает характер песни: сколько чирпов, вверх или вниз, где в стерео.',
  params: {
    glide: { min: 1, max: 2, default: 1.35, describe: 'Глубина скольжения: во сколько раз отличается начало чирпа' },
    decay: { min: 0.02, max: 0.3, curve: 'exp', default: 0.07, describe: 'Длина одного чирпа, с' },
    spacing: { min: 0.03, max: 0.2, curve: 'exp', default: 0.075, describe: 'Пауза между чирпами, с' },
    brightness: { min: 0, max: 3, default: 0.8, describe: 'Индекс FM: от чистого свиста к «трели»' },
    chirps: { min: 1, max: 6, default: 4, describe: 'Наибольшее число чирпов в песне' },
    spread: { min: 0, max: 1, default: 0.8, describe: 'Ширина разброса по стерео' }
  },
  create: createBirds
})
