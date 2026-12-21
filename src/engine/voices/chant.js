import * as Tone from 'tone'

import { createHitLog } from './envelope.js'

// Напев: формантный синтезатор — «голос у костра».
// Пила и саб-синус проходят через три параллельных полосовых фильтра,
// настроенных на форманты гласных. Параметр vowel плавно ведёт голос
// по гласным у → о → а → э: тёмный и закрытый звук — открытый и яркий.
// Тонкий шумовой слой через те же форманты даёт дыхание, вибрато
// раскрывается только на длинных нотах.

// Форманты гласных: частоты F1–F3 (Гц) и их относительные уровни
const VOWELS = [
  { name: 'у', f: [325, 700, 2530], g: [1, 0.3, 0.1] },
  { name: 'о', f: [450, 800, 2830], g: [1, 0.45, 0.12] },
  { name: 'а', f: [800, 1150, 2900], g: [1, 0.6, 0.2] },
  { name: 'э', f: [400, 1700, 2600], g: [1, 0.5, 0.3] }
]

const FORMANT_Q = [7, 9, 11]

function vowelAt(morph) {
  const position = Math.max(0, Math.min(0.9999, morph)) * (VOWELS.length - 1)
  const index = Math.floor(position)
  const t = position - index
  const a = VOWELS[index]
  const b = VOWELS[index + 1]

  return {
    f: a.f.map((f, i) => f + (b.f[i] - f) * t),
    g: a.g.map((g, i) => g + (b.g[i] - g) * t)
  }
}

function createChant({ channel }) {
  const state = {}

  const saw = new Tone.Oscillator({ type: 'sawtooth', frequency: 523 }).start()
  const sub = new Tone.Oscillator({ type: 'sine', frequency: 261 }).start()
  const breath = new Tone.Noise('pink').start()

  const source = new Tone.Gain(1)
  const subGain = new Tone.Gain(0.35)
  const breathGain = new Tone.Gain(0.06)

  saw.connect(source)
  breath.chain(breathGain, source)

  // Вибрато: LFO → глубина (раскрывается на длинных нотах) → высота
  const vibrato = new Tone.LFO({ frequency: 5.2, min: -1, max: 1 }).start()
  const vibratoDepth = new Tone.Gain(0)
  vibrato.connect(vibratoDepth)
  vibratoDepth.connect(saw.detune)
  vibratoDepth.connect(sub.detune)

  // Формантный фильтр
  const formants = FORMANT_Q.map((Q) => new Tone.Filter({ type: 'bandpass', frequency: 800, Q }))
  const formantGains = formants.map(() => new Tone.Gain(0))
  const makeup = new Tone.Gain(3.2)

  formants.forEach((filter, i) => {
    source.connect(filter)
    filter.chain(formantGains[i], makeup)
  })

  const amp = new Tone.Gain(0)
  makeup.connect(amp)
  sub.chain(subGain, amp)
  amp.connect(channel)

  const hits = createHitLog()

  function applyVowel(morph, time) {
    const { f, g } = vowelAt(morph)
    formants.forEach((filter, i) => filter.frequency.linearRampToValueAtTime(f[i], time))
    formantGains.forEach((gain, i) => gain.gain.linearRampToValueAtTime(g[i], time))
  }

  const params = {
    // Гласная: 0 — «у» (тёмная), 1 — «э» (яркая)
    vowel: { min: 0, max: 1, value: 0.55, apply: (v, time) => applyVowel(v, time) },
    // Дыхание: шум через форманты
    breath: {
      min: 0,
      max: 0.4,
      value: 0.06,
      apply: (v, time) => breathGain.gain.linearRampToValueAtTime(v, time)
    },
    // Саб на октаву ниже — тело голоса
    body: {
      min: 0,
      max: 1,
      value: 0.35,
      apply: (v, time) => subGain.gain.linearRampToValueAtTime(v, time)
    },
    // Глубина вибрато на длинных нотах, центы
    vibrato: { min: 0, max: 50, value: 18, apply: (v) => (state.vibrato = v) },
    glide: { min: 0.005, max: 0.25, curve: 'exp', value: 0.035, apply: (v) => (state.glide = v) },
    attack: { min: 0.003, max: 0.3, curve: 'exp', value: 0.012, apply: (v) => (state.attack = v) },
    release: { min: 0.02, max: 1.5, curve: 'exp', value: 0.18, apply: (v) => (state.release = v) }
  }

  function trigger(time, { velocity = 0.8, note, duration, slideIn }) {
    const frequency = Tone.Frequency(note, 'midi').toFrequency()
    const glide = slideIn ? state.glide * 3 : state.glide

    saw.frequency.cancelAndHoldAtTime(time)
    saw.frequency.exponentialRampToValueAtTime(frequency, time + glide)
    sub.frequency.cancelAndHoldAtTime(time)
    sub.frequency.exponentialRampToValueAtTime(frequency / 2, time + glide)

    // Вибрато только на длинных нотах и с задержкой — как у певца
    vibratoDepth.gain.cancelAndHoldAtTime(time)
    vibratoDepth.gain.setValueAtTime(0, time)
    if (duration > 0.25) {
      vibratoDepth.gain.linearRampToValueAtTime(state.vibrato, time + Math.min(0.45, duration * 0.6))
    }

    const end = time + Math.max(state.attack, duration * 0.92)
    const gain = amp.gain
    gain.cancelAndHoldAtTime(time)
    gain.linearRampToValueAtTime(velocity, time + state.attack)
    gain.linearRampToValueAtTime(velocity * 0.82, end)
    gain.linearRampToValueAtTime(0, end + state.release)

    hits.add(time)
  }

  return { params, trigger, hits }
}

export { createChant, VOWELS }
