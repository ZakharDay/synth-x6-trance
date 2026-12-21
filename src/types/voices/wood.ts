import * as Tone from 'tone'

import { percussive, createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Деревянная перкуссия: FM-щипок с негармоничным модулятором (дерево,
// маримба, полый ствол) и лёгким спадом высоты в атаке.
// Ритм задаёт евклидов модулятор, ноты — квантайзер.

const WOOD_RATIO = 3.47

function createWood({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const carrier = new Tone.Oscillator({ type: 'sine', frequency: 300 }).start()
  const modulator = new Tone.Oscillator({ type: 'sine', frequency: 300 * WOOD_RATIO }).start()
  const index = new Tone.Gain(0)
  const amp = new Tone.Gain(0)
  const panner = new Tone.Panner(0)

  modulator.chain(index, carrier.frequency)
  carrier.chain(amp, panner, channel)

  const hits = createHitLog()

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    decay: (v) => (state.decay = v),
    hardness: (v) => (state.hardness = v),
    pitchDrop: (v) => (state.pitchDrop = v),
    pan: (v, time) => panner.pan.linearRampToValueAtTime(v, time)
  }

  function trigger(time: number, { velocity = 1, note = 60 }: VoiceEvent) {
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

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'wood',
  describe: 'Деревянная перкуссия: FM-щипок с негармоничным модулятором (дерево, маримба, полый ствол) и лёгким спадом высоты в атаке. Ритм задаёт евклидов модулятор, ноты — квантайзер.',
  params: {
    decay: { min: 0.03, max: 0.6, curve: 'exp', default: 0.16, describe: 'Затухание, с' },
    hardness: { min: 0, max: 4, default: 1.6, describe: 'Жёсткость удара: начальный индекс FM' },
    pitchDrop: { min: 0, max: 0.5, default: 0.08, describe: 'На сколько выше начинается удар (доля частоты)' },
    pan: { min: -1, max: 1, default: -0.2, describe: 'Панорама: −1 слева, 1 справа' }
  },
  create: createWood
})
