import * as Tone from 'tone'

import { percussive, createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Арпеджио: короткий щипок — квадрат + расстроенная пила через ФНЧ
// с быстрой огибающей. Яркость (arp.cutoff) двигает «LFO 13 тактов» (wave),
// пространство даёт задержка 3/16.

function createArp({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const square = new Tone.Oscillator({ type: 'square', frequency: 440 }).start()
  const saw = new Tone.Oscillator({ type: 'sawtooth', frequency: 440, detune: 9 }).start()
  const mix = new Tone.Gain(0.35)
  const filter = new Tone.Filter({ type: 'lowpass', rolloff: -24, frequency: 1500, Q: 3 })

  const filterEnv = new Tone.Signal(0)
  const filterEnvDepth = new Tone.Gain(2500)
  filterEnv.chain(filterEnvDepth, filter.frequency)

  const amp = new Tone.Gain(0)

  square.connect(mix)
  saw.connect(mix)
  mix.chain(filter, amp, channel)

  const hits = createHitLog()

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    cutoff: (v, time) => filter.frequency.linearRampToValueAtTime(v, time),
    resonance: (v, time) => filter.Q.linearRampToValueAtTime(v, time),
    envAmount: (v, time) => filterEnvDepth.gain.linearRampToValueAtTime(v, time),
    decay: (v) => (state.decay = v)
  }

  function trigger(time: number, { velocity = 0.75, note = 60 }: VoiceEvent) {
    const frequency = Tone.Frequency(note, 'midi').toFrequency()

    square.frequency.setValueAtTime(frequency, time)
    saw.frequency.setValueAtTime(frequency, time)

    filterEnv.cancelAndHoldAtTime(time)
    filterEnv.setValueAtTime(1, time)
    filterEnv.exponentialRampToValueAtTime(0.001, time + state.decay * 0.8)

    percussive(amp.gain, time, { peak: velocity, attack: 0.002, decay: state.decay })

    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'arp',
  describe: 'Арпеджио: короткий щипок — квадрат + расстроенная пила через ФНЧ с быстрой огибающей. Яркость (arp.cutoff) двигает «LFO 13 тактов» (wave), пространство даёт задержка 3/16.',
  params: {
    cutoff: { min: 200, max: 8000, curve: 'exp', default: 1500, describe: 'Базовый срез фильтра, Гц' },
    resonance: { min: 0.5, max: 12, curve: 'exp', default: 3, describe: 'Резонанс фильтра' },
    envAmount: { min: 0, max: 6000, default: 2500, describe: 'Насколько огибающая открывает фильтр, Гц' },
    decay: { min: 0.03, max: 0.5, curve: 'exp', default: 0.12, describe: 'Затухание ноты, с' }
  },
  create: createArp
})
