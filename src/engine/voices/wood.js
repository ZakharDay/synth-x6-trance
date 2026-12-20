import * as Tone from 'tone'

import { percussive, createHitLog } from './envelope.js'

// Деревянная перкуссия: FM-щипок с негармоничным модулятором (дерево,
// маримба, полый ствол) и лёгким спадом высоты в атаке.
// Ритм задаёт евклидов модулятор, ноты — квантайзер.

const WOOD_RATIO = 3.47

function createWood({ channel }) {
  const state = {}

  const carrier = new Tone.Oscillator({ type: 'sine', frequency: 300 }).start()
  const modulator = new Tone.Oscillator({ type: 'sine', frequency: 300 * WOOD_RATIO }).start()
  const index = new Tone.Gain(0)
  const amp = new Tone.Gain(0)
  const panner = new Tone.Panner(0)

  modulator.chain(index, carrier.frequency)
  carrier.chain(amp, panner, channel)

  const hits = createHitLog()

  const params = {
    // Затухание, с
    decay: { min: 0.03, max: 0.6, curve: 'exp', value: 0.16, apply: (v) => (state.decay = v) },
    // Жёсткость удара: начальный индекс FM
    hardness: { min: 0, max: 4, value: 1.6, apply: (v) => (state.hardness = v) },
    // На сколько выше начинается удар (доля частоты)
    pitchDrop: { min: 0, max: 0.5, value: 0.08, apply: (v) => (state.pitchDrop = v) },
    pan: {
      min: -1,
      max: 1,
      value: -0.2,
      apply: (v, time) => panner.pan.linearRampToValueAtTime(v, time)
    }
  }

  function trigger(time, { velocity = 1, note }) {
    const frequency = Tone.Frequency(note, 'midi').toFrequency()
    const start = frequency * (1 + state.pitchDrop)

    carrier.frequency.cancelAndHoldAtTime(time)
    carrier.frequency.setValueAtTime(start, time)
    carrier.frequency.exponentialRampToValueAtTime(frequency, time + 0.015)

    modulator.frequency.cancelAndHoldAtTime(time)
    modulator.frequency.setValueAtTime(start * WOOD_RATIO, time)
    modulator.frequency.exponentialRampToValueAtTime(frequency * WOOD_RATIO, time + 0.015)

    index.gain.cancelAndHoldAtTime(time)
    index.gain.setValueAtTime(frequency * state.hardness, time)
    index.gain.exponentialRampToValueAtTime(1, time + 0.03)

    percussive(amp.gain, time, { peak: velocity, decay: state.decay })

    hits.add(time)
  }

  return { params, trigger, hits }
}

export { createWood }
