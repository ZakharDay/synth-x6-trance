import * as Tone from 'tone'

import { percussive, createHitLog } from './envelope.js'

// Бочка psytrance: синус со спадом высоты + щелчок из шума + сатурация.
// Короткая: должна затухнуть до второй шестнадцатой, где вступает бас.
// Осциллятор создаётся на каждый удар, чтобы фаза всегда начиналась с нуля
// и атака звучала одинаково.

function tanhCurve(amount) {
  const k = 1 + amount * 6
  const norm = Math.tanh(k)
  return (x) => Math.tanh(k * x) / norm
}

function createKick({ channel }) {
  const state = {}

  const body = new Tone.Gain(0)
  const clickGain = new Tone.Gain(0)
  const shaper = new Tone.WaveShaper(tanhCurve(0.5), 2048)
  const out = new Tone.Gain(1)

  const noise = new Tone.Noise('white').start()
  const clickFilter = new Tone.Filter({ type: 'highpass', frequency: 3000 })

  noise.chain(clickFilter, clickGain, shaper)
  body.connect(shaper)
  shaper.chain(out, channel)

  const hits = createHitLog()

  const params = {
    // Конечная высота тела, Гц (по умолчанию C2 — тоника)
    pitch: { min: 40, max: 100, curve: 'exp', value: 65.4, apply: (v) => (state.pitch = v) },
    // Во сколько раз выше начинается удар
    punch: { min: 1, max: 5, value: 2.6, apply: (v) => (state.punch = v) },
    // Время спада высоты, с
    pitchDecay: { min: 0.005, max: 0.15, curve: 'exp', value: 0.035, apply: (v) => (state.pitchDecay = v) },
    // Затухание тела, с
    decay: { min: 0.05, max: 0.6, curve: 'exp', value: 0.16, apply: (v) => (state.decay = v) },
    // Громкость щелчка
    click: { min: 0, max: 1, value: 0.35, apply: (v) => (state.click = v) },
    // Тон щелчка, Гц
    clickTone: {
      min: 1000,
      max: 12000,
      curve: 'exp',
      value: 3500,
      apply: (v, time) => clickFilter.frequency.setValueAtTime(v, time)
    },
    // Сатурация: перегруз на входе шейпера
    drive: {
      min: 0.5,
      max: 3,
      value: 1.2,
      apply: (v, time) => {
        state.drive = v
        out.gain.setValueAtTime(1 / Math.sqrt(v), time)
      }
    }
  }

  function trigger(time, { velocity = 1 }) {
    const start = state.pitch * state.punch
    const length = state.decay + 0.05

    const osc = new Tone.Oscillator({ type: 'sine', frequency: start })
    osc.connect(body)
    osc.frequency.setValueAtTime(start, time)
    osc.frequency.exponentialRampToValueAtTime(state.pitch, time + state.pitchDecay)
    osc.start(time).stop(time + length)
    osc.onstop = () => osc.dispose()

    percussive(body.gain, time, { peak: velocity * state.drive, decay: state.decay })
    percussive(clickGain.gain, time, {
      peak: velocity * state.click * state.drive,
      decay: 0.008
    })

    hits.add(time)
  }

  return { params, trigger, hits }
}

export { createKick }
