import * as Tone from 'tone'

import { createHitLog } from './envelope.js'

// Лид: электронный пситранс-лид. Две расстроенные пульс-волны с медленной
// широтно-импульсной модуляцией (PWM) и саб → резонансный ФНЧ 24 дБ/окт
// с огибающей на ноту → лёгкий фейзер. Срез ведёт энергия цикла:
// в «Костре» лид раскрыт, в «Океане» звучит глуше.
// Огибающая фильтра прибавляется к базовому срезу, как у acid и баса.

function createLead({ channel }) {
  const state = {}

  const pulseA = new Tone.PulseOscillator({ frequency: 523, width: 0.35 }).start()
  const pulseB = new Tone.PulseOscillator({ frequency: 523, width: 0.35, detune: 9 }).start()
  const sub = new Tone.Oscillator({ type: 'sine', frequency: 261 }).start()

  // PWM: медленное «дыхание» тембра, у второго осциллятора в противофазе
  const pwmA = new Tone.LFO({ frequency: 0.23, min: 0.12, max: 0.5 }).start()
  const pwmB = new Tone.LFO({ frequency: 0.23, min: 0.12, max: 0.5, phase: 180 }).start()
  pwmA.connect(pulseA.width)
  pwmB.connect(pulseB.width)

  const mix = new Tone.Gain(0.4)
  const subGain = new Tone.Gain(0.25)
  pulseA.connect(mix)
  pulseB.connect(mix)

  const filter = new Tone.Filter({ type: 'lowpass', rolloff: -24, frequency: 1200, Q: 5 })
  const filterEnv = new Tone.Signal(0)
  const filterEnvDepth = new Tone.Gain(1800)
  filterEnv.chain(filterEnvDepth, filter.frequency)

  const phaser = new Tone.Phaser({ frequency: 0.15, octaves: 3, baseFrequency: 500, wet: 0.3 })
  const amp = new Tone.Gain(0)

  mix.connect(filter)
  sub.chain(subGain, amp)
  filter.chain(phaser, amp)
  amp.connect(channel)

  const hits = createHitLog()

  const params = {
    cutoff: {
      min: 200,
      max: 8000,
      curve: 'exp',
      value: 1200,
      apply: (v, time) => filter.frequency.linearRampToValueAtTime(v, time)
    },
    resonance: {
      min: 0.5,
      max: 15,
      curve: 'exp',
      value: 5,
      apply: (v, time) => filter.Q.linearRampToValueAtTime(v, time)
    },
    envAmount: {
      min: 0,
      max: 6000,
      value: 1800,
      apply: (v, time) => filterEnvDepth.gain.linearRampToValueAtTime(v, time)
    },
    envDecay: { min: 0.05, max: 1.5, curve: 'exp', value: 0.35, apply: (v) => (state.envDecay = v) },
    phaser: {
      min: 0,
      max: 1,
      value: 0.3,
      apply: (v, time) => phaser.wet.linearRampToValueAtTime(v, time)
    },
    sub: {
      min: 0,
      max: 1,
      value: 0.25,
      apply: (v, time) => subGain.gain.linearRampToValueAtTime(v, time)
    },
    glide: { min: 0.005, max: 0.25, curve: 'exp', value: 0.03, apply: (v) => (state.glide = v) },
    attack: { min: 0.002, max: 0.3, curve: 'exp', value: 0.006, apply: (v) => (state.attack = v) },
    release: { min: 0.02, max: 1.5, curve: 'exp', value: 0.15, apply: (v) => (state.release = v) }
  }

  function trigger(time, { velocity = 0.8, note, duration, slideIn }) {
    const frequency = Tone.Frequency(note, 'midi').toFrequency()
    const glide = slideIn ? state.glide * 3 : state.glide

    ;[pulseA, pulseB].forEach((osc) => {
      osc.frequency.cancelAndHoldAtTime(time)
      osc.frequency.exponentialRampToValueAtTime(frequency, time + glide)
    })
    sub.frequency.cancelAndHoldAtTime(time)
    sub.frequency.exponentialRampToValueAtTime(frequency / 2, time + glide)

    filterEnv.cancelAndHoldAtTime(time)
    filterEnv.setValueAtTime(1, time)
    filterEnv.exponentialRampToValueAtTime(0.001, time + state.envDecay)

    const end = time + Math.max(state.attack, duration * 0.95)
    const gain = amp.gain
    gain.cancelAndHoldAtTime(time)
    gain.linearRampToValueAtTime(velocity, time + state.attack)
    gain.linearRampToValueAtTime(velocity * 0.85, end)
    gain.linearRampToValueAtTime(0, end + state.release)

    hits.add(time)
  }

  return { params, trigger, hits }
}

export { createLead }
