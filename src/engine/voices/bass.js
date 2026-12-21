import * as Tone from 'tone'

import { gated, createHitLog } from './envelope.js'

// Катящийся бас: две расстроенные пилы + синус-саб → ФНЧ 24 дБ/окт.
// У фильтра своя огибающая на каждую ноту: она прибавляется к базовому срезу,
// поэтому модуляция среза (bass.cutoff) и огибающая не мешают друг другу.

function createBass({ channel }) {
  const state = {}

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

  const params = {
    // Базовый срез фильтра, Гц
    cutoff: {
      min: 60,
      max: 4000,
      curve: 'exp',
      value: 220,
      apply: (v, time) => filter.frequency.linearRampToValueAtTime(v, time)
    },
    resonance: {
      min: 0.5,
      max: 14,
      curve: 'exp',
      value: 3,
      apply: (v, time) => filter.Q.linearRampToValueAtTime(v, time)
    },
    // Насколько огибающая открывает фильтр, Гц
    envAmount: {
      min: 0,
      max: 6000,
      value: 1400,
      apply: (v, time) => filterEnvDepth.gain.linearRampToValueAtTime(v, time)
    },
    // Затухание огибающей фильтра, с
    envDecay: { min: 0.01, max: 0.4, curve: 'exp', value: 0.07, apply: (v) => (state.envDecay = v) },
    // Длина ноты в долях шестнадцатой
    gate: { min: 0.15, max: 1, value: 0.6, apply: (v) => (state.gate = v) },
    sub: {
      min: 0,
      max: 1,
      value: 0.55,
      apply: (v, time) => subGain.gain.linearRampToValueAtTime(v, time)
    },
    // Громкость пил: меньше — меньше середины и жужжания, бас глубже
    saw: {
      min: 0,
      max: 1,
      value: 0.5,
      apply: (v, time) => sawGain.gain.linearRampToValueAtTime(v, time)
    },
    // Атака ноты, с: чуть длиннее — мягче щелчок в начале
    attack: { min: 0.001, max: 0.02, curve: 'exp', value: 0.002, apply: (v) => (state.attack = v) },
    detune: {
      min: 0,
      max: 30,
      value: 7,
      apply: (v, time) => {
        sawA.detune.linearRampToValueAtTime(-v, time)
        sawB.detune.linearRampToValueAtTime(v, time)
      }
    }
  }

  function trigger(time, { velocity = 1, note, step }) {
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

  return { params, trigger, hits }
}

export { createBass }
