import * as Tone from 'tone'

import { gated, createHitLog } from './envelope.js'

// Acid в духе TB-303: пила → резонансный ФНЧ 24 дБ/окт с огибающей на ноту,
// акценты (ярче и громче), глайды между нотами, лёгкий перегруз.
// Огибающая фильтра прибавляется к базовому срезу (acid.cutoff), поэтому
// медленная модуляция среза и быстрая огибающая не мешают друг другу.

function createAcid({ channel }) {
  const state = {}

  const osc = new Tone.Oscillator({ type: 'sawtooth', frequency: 130 }).start()
  const filter = new Tone.Filter({ type: 'lowpass', rolloff: -24, frequency: 500, Q: 8 })

  const filterEnv = new Tone.Signal(0)
  const filterEnvDepth = new Tone.Gain(2000)
  filterEnv.chain(filterEnvDepth, filter.frequency)

  const drive = new Tone.Distortion({ distortion: 0.3, oversample: '2x' })
  const amp = new Tone.Gain(0)

  osc.chain(filter, drive, amp, channel)

  const hits = createHitLog()

  const params = {
    cutoff: {
      min: 100,
      max: 5000,
      curve: 'exp',
      value: 500,
      apply: (v, time) => filter.frequency.linearRampToValueAtTime(v, time)
    },
    resonance: {
      min: 1,
      max: 22,
      curve: 'exp',
      value: 9,
      apply: (v, time) => filter.Q.linearRampToValueAtTime(v, time)
    },
    envAmount: {
      min: 0,
      max: 6000,
      value: 2200,
      apply: (v, time) => filterEnvDepth.gain.linearRampToValueAtTime(v, time)
    },
    envDecay: { min: 0.03, max: 0.6, curve: 'exp', value: 0.16, apply: (v) => (state.envDecay = v) },
    // Насколько акцент ярче обычной ноты
    accent: { min: 0, max: 1, value: 0.6, apply: (v) => (state.accent = v) },
    // Время глайда, с
    glide: { min: 0.01, max: 0.2, curve: 'exp', value: 0.06, apply: (v) => (state.glide = v) },
    // Длина ноты в долях её длительности
    gate: { min: 0.2, max: 1, value: 0.55, apply: (v) => (state.gate = v) },
    drive: {
      min: 0,
      max: 1,
      value: 0.3,
      apply: (v) => (drive.distortion = v)
    },
    pan: {
      min: -1,
      max: 1,
      value: 0,
      apply: (v, time) => channel.pan.linearRampToValueAtTime(v, time)
    }
  }

  function trigger(time, { velocity = 0.7, note, accent, slide, slideIn, duration }) {
    const frequency = Tone.Frequency(note, 'midi').toFrequency()
    const boost = accent ? 1 + state.accent : 1

    if (slideIn) {
      // Глайд: высота плывёт, огибающие не перезапускаются
      osc.frequency.cancelAndHoldAtTime(time)
      osc.frequency.exponentialRampToValueAtTime(frequency, time + state.glide)
    } else {
      osc.frequency.cancelAndHoldAtTime(time)
      osc.frequency.setValueAtTime(frequency, time)

      filterEnv.cancelAndHoldAtTime(time)
      filterEnv.setValueAtTime(boost, time)
      filterEnv.exponentialRampToValueAtTime(0.001, time + state.envDecay * (accent ? 0.7 : 1))
    }

    // Нота со слайдом держится до следующей, иначе — gate от длительности
    const hold = slide ? duration * 1.02 : duration * state.gate

    gated(amp.gain, time, {
      peak: Math.min(1, velocity * (accent ? 1.15 : 1)),
      attack: slideIn ? 0.001 : 0.003,
      hold,
      release: 0.02
    })

    hits.add(time)
  }

  return { params, trigger, hits }
}

export { createAcid }
