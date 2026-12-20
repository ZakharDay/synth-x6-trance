import * as Tone from 'tone'

import { percussive, createHitLog } from './envelope.js'

// Птицы: короткие FM-чирпы со скольжением высоты.
// Нота приходит из квантайзера (в ладу), а значение события (0…1) решает
// характер песни: сколько чирпов, вверх или вниз, где в стерео.

function createBirds({ channel }) {
  const state = {}

  const carrier = new Tone.Oscillator({ type: 'sine', frequency: 2000 }).start()
  const modulator = new Tone.Oscillator({ type: 'sine', frequency: 4000 }).start()
  const index = new Tone.Gain(0)
  const amp = new Tone.Gain(0)
  const panner = new Tone.Panner(0)

  modulator.chain(index, carrier.frequency)
  carrier.chain(amp, panner, channel)

  const hits = createHitLog()

  const params = {
    // Глубина скольжения: во сколько раз отличается начало чирпа
    glide: { min: 1, max: 2, value: 1.35, apply: (v) => (state.glide = v) },
    // Длина одного чирпа, с
    decay: { min: 0.02, max: 0.3, curve: 'exp', value: 0.07, apply: (v) => (state.decay = v) },
    // Пауза между чирпами, с
    spacing: { min: 0.03, max: 0.2, curve: 'exp', value: 0.075, apply: (v) => (state.spacing = v) },
    // Индекс FM: от чистого свиста к «трели»
    brightness: { min: 0, max: 3, value: 0.8, apply: (v) => (state.brightness = v) },
    // Наибольшее число чирпов в песне
    chirps: { min: 1, max: 6, value: 4, apply: (v) => (state.chirps = v) },
    // Ширина разброса по стерео
    spread: { min: 0, max: 1, value: 0.8, apply: (v) => (state.spread = v) }
  }

  function trigger(time, { velocity = 1, note, value = 0.5 }) {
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

  return { params, trigger, hits }
}

export { createBirds }
