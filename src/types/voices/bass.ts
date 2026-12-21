import * as Tone from 'tone'

import { gated, createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Катящийся бас: две расстроенные пилы + синус-саб → ФНЧ 24 дБ/окт.
// У фильтра своя огибающая на каждую ноту: она прибавляется к базовому срезу,
// поэтому модуляция среза (bass.cutoff) и огибающая не мешают друг другу.

function createBass({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const sawA = new Tone.Oscillator({ type: 'sawtooth', detune: -7 }).start()
  const sawB = new Tone.Oscillator({ type: 'sawtooth', detune: 7 }).start()
  const sub = new Tone.Oscillator({ type: 'sine' }).start()

  const sawGain = new Tone.Gain(0.5)
  const subGain = new Tone.Gain(0.6)
  const filter = new Tone.Filter({ type: 'lowpass', rolloff: -24, frequency: 200, Q: 2 })

  // Огибающая фильтра: сигнал 0…1 × глубина в Гц → вход частоты фильтра
  const filterEnv = new Tone.Signal(0)
  const filterEnvDepth = new Tone.Gain(1500)
  filterEnv.chain(filterEnvDepth, filter.frequency)

  const amp = new Tone.Gain(0)
  const out = new Tone.Gain(1)

  sawA.connect(sawGain)
  sawB.connect(sawGain)
  sawGain.connect(filter)
  sub.connect(subGain)
  subGain.connect(amp)
  filter.connect(amp)
  amp.chain(out, channel)

  const hits = createHitLog()

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    cutoff: (v, time) => filter.frequency.linearRampToValueAtTime(v, time),
    resonance: (v, time) => filter.Q.linearRampToValueAtTime(v, time),
    envAmount: (v, time) => filterEnvDepth.gain.linearRampToValueAtTime(v, time),
    envDecay: (v) => (state.envDecay = v),
    gate: (v) => (state.gate = v),
    sub: (v, time) => subGain.gain.linearRampToValueAtTime(v, time),
    saw: (v, time) => sawGain.gain.linearRampToValueAtTime(v, time),
    attack: (v) => (state.attack = v),
    detune: (v, time) => {
      sawA.detune.linearRampToValueAtTime(-v, time)
      sawB.detune.linearRampToValueAtTime(v, time)
    }
  }

  function trigger(time: number, { velocity = 1, note = 36, step = 0.1 }: VoiceEvent) {
    const frequency = Tone.Frequency(note, 'midi').toFrequency()

    sawA.frequency.setValueAtTime(frequency, time)
    sawB.frequency.setValueAtTime(frequency, time)
    sub.frequency.setValueAtTime(frequency, time)

    filterEnv.cancelAndHoldAtTime(time)
    filterEnv.setValueAtTime(velocity, time)
    filterEnv.exponentialRampToValueAtTime(0.001, time + state.envDecay)

    gated(amp.gain, time, {
      peak: velocity,
      attack: state.attack,
      hold: step * state.gate,
      release: 0.012
    })

    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'bass',
  // Строки секвенсора: октава, септима, квинта, кварта, терция, фригийская секунда, корень
  ui: { rows: [12, 10, 7, 5, 3, 1, 0] },
  describe: 'Катящийся бас: две расстроенные пилы + синус-саб → ФНЧ 24 дБ/окт. У фильтра своя огибающая на каждую ноту: она прибавляется к базовому срезу, поэтому модуляция среза (bass.cutoff) и огибающая не мешают друг другу.',
  params: {
    cutoff: { min: 60, max: 4000, curve: 'exp', default: 220, describe: 'Базовый срез фильтра, Гц' },
    resonance: { min: 0.5, max: 14, curve: 'exp', default: 3, describe: 'Резонанс фильтра' },
    envAmount: { min: 0, max: 6000, default: 1400, describe: 'Насколько огибающая открывает фильтр, Гц' },
    envDecay: { min: 0.01, max: 0.4, curve: 'exp', default: 0.07, describe: 'Затухание огибающей фильтра, с' },
    gate: { min: 0.15, max: 1, default: 0.6, describe: 'Длина ноты в долях шестнадцатой' },
    sub: { min: 0, max: 1, default: 0.55, describe: 'Громкость синус-саба' },
    saw: { min: 0, max: 1, default: 0.5, describe: 'Громкость пил: меньше — меньше середины и жужжания, бас глубже' },
    attack: { min: 0.001, max: 0.02, curve: 'exp', default: 0.002, describe: 'Атака ноты, с: чуть длиннее — мягче щелчок в начале' },
    detune: { min: 0, max: 30, default: 7, describe: 'Расстройка пил, центы' }
  },
  create: createBass
})
