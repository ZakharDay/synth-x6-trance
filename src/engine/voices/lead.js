import * as Tone from 'tone'

import { createHitLog } from './envelope.js'

// Лид: goa-лид. Две слегка расстроенные пилы и квадрат на октаву
// выше → резонансный ФНЧ 24 дБ/окт с хлёсткой огибающей на ноту →
// перегруз после фильтра (с высоким резонансом и drive — «визжит») → срез низов.
// Между нотами — глайды, на длинных нотах раскрывается вибрато.
// Огибающая фильтра прибавляется к базовому срезу, который ведёт энергия цикла.

function createLead({ channel }) {
  const state = {}

  const sawA = new Tone.Oscillator({ type: 'sawtooth', frequency: 523, detune: -6 }).start()
  const sawB = new Tone.Oscillator({ type: 'sawtooth', frequency: 523, detune: 6 }).start()
  const square = new Tone.Oscillator({ type: 'square', frequency: 1046 }).start()
  const oscillators = [sawA, sawB, square]

  const sawGain = new Tone.Gain(0.4)
  const squareGain = new Tone.Gain(0.12)
  sawA.connect(sawGain)
  sawB.connect(sawGain)
  square.connect(squareGain)

  const filter = new Tone.Filter({ type: 'lowpass', rolloff: -24, frequency: 900, Q: 12 })
  const filterEnv = new Tone.Signal(0)
  const filterEnvDepth = new Tone.Gain(3500)
  filterEnv.chain(filterEnvDepth, filter.frequency)

  const drive = new Tone.Distortion({ distortion: 0.45, oversample: '4x' })
  const lowCut = new Tone.Filter({ type: 'highpass', frequency: 180 })
  const amp = new Tone.Gain(0)

  sawGain.connect(filter)
  squareGain.connect(filter)
  filter.chain(drive, lowCut, amp, channel)

  // Вибрато на высоту всех осцилляторов, глубина раскрывается на длинных нотах
  const vibrato = new Tone.LFO({ frequency: 6.2, min: -1, max: 1 }).start()
  const vibratoDepth = new Tone.Gain(0)
  vibrato.connect(vibratoDepth)
  oscillators.forEach((osc) => vibratoDepth.connect(osc.detune))

  const hits = createHitLog()
  let lastDrive = 0.45

  const params = {
    cutoff: {
      min: 150,
      max: 6000,
      curve: 'exp',
      value: 900,
      apply: (v, time) => filter.frequency.linearRampToValueAtTime(v, time)
    },
    resonance: {
      min: 1,
      max: 25,
      curve: 'exp',
      value: 12,
      apply: (v, time) => filter.Q.linearRampToValueAtTime(v, time)
    },
    envAmount: {
      min: 0,
      max: 8000,
      value: 3500,
      apply: (v, time) => filterEnvDepth.gain.linearRampToValueAtTime(v, time)
    },
    envDecay: { min: 0.03, max: 1, curve: 'exp', value: 0.22, apply: (v) => (state.envDecay = v) },
    // Перегруз после фильтра. Кривая шейпера пересчитывается при изменении,
    // поэтому игнорируем мелкие сдвиги
    drive: {
      min: 0,
      max: 1,
      value: 0.45,
      apply: (v) => {
        if (Math.abs(v - lastDrive) < 0.02) return
        lastDrive = v
        drive.distortion = v
      }
    },
    // Доля квадрата на октаву выше — «свист» поверх пил
    edge: {
      min: 0,
      max: 0.5,
      value: 0.12,
      apply: (v, time) => squareGain.gain.linearRampToValueAtTime(v, time)
    },
    glide: { min: 0.01, max: 0.3, curve: 'exp', value: 0.07, apply: (v) => (state.glide = v) },
    vibrato: { min: 0, max: 60, value: 14, apply: (v) => (state.vibrato = v) },
    attack: { min: 0.002, max: 0.2, curve: 'exp', value: 0.004, apply: (v) => (state.attack = v) },
    release: { min: 0.02, max: 1, curve: 'exp', value: 0.12, apply: (v) => (state.release = v) }
  }

  function trigger(time, { velocity = 0.8, note, duration, slide, slideIn }) {
    const frequency = Tone.Frequency(note, 'midi').toFrequency()
    // Каждая нота подъезжает глайдом; помеченная слайдом — длинным
    const glide = slideIn ? state.glide * 2.5 : state.glide * 0.4

    sawA.frequency.cancelAndHoldAtTime(time)
    sawA.frequency.exponentialRampToValueAtTime(frequency, time + glide)
    sawB.frequency.cancelAndHoldAtTime(time)
    sawB.frequency.exponentialRampToValueAtTime(frequency, time + glide)
    square.frequency.cancelAndHoldAtTime(time)
    square.frequency.exponentialRampToValueAtTime(frequency * 2, time + glide)

    // После слайда фильтр не перезапускается — нота «доезжает», а не бьёт
    if (!slideIn) {
      filterEnv.cancelAndHoldAtTime(time)
      filterEnv.setValueAtTime(1, time)
      filterEnv.exponentialRampToValueAtTime(0.001, time + state.envDecay)
    }

    vibratoDepth.gain.cancelAndHoldAtTime(time)
    vibratoDepth.gain.setValueAtTime(0, time)
    if (duration > 0.3) {
      vibratoDepth.gain.linearRampToValueAtTime(state.vibrato, time + Math.min(0.5, duration * 0.6))
    }

    // Нота со слайдом держится до следующей, без провала громкости
    const end = time + Math.max(state.attack, duration * (slide ? 1.02 : 0.96))
    const gain = amp.gain
    gain.cancelAndHoldAtTime(time)
    gain.linearRampToValueAtTime(velocity, time + (slideIn ? 0.002 : state.attack))
    gain.linearRampToValueAtTime(velocity * 0.9, end)
    gain.linearRampToValueAtTime(0, end + state.release)

    hits.add(time)
  }

  return { params, trigger, hits }
}

export { createLead }
