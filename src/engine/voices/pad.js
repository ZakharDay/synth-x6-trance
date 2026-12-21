import * as Tone from 'tone'

import { createHitLog } from './envelope.js'

// Пэд: тёплый аккорд из «толстых» пил, медленная атака и длинный хвост.
// «Плавный рандом» (drift) двигает расстройку и ширину — тёплый ночной воздух.

function createPad({ channel }) {
  const state = {}

  const synth = new Tone.PolySynth(Tone.Synth, {
    maxPolyphony: 8,
    oscillator: { type: 'fatsawtooth', count: 3, spread: 30 },
    envelope: { attack: 0.8, decay: 0.6, sustain: 0.8, release: 2.5 }
  })
  synth.volume.value = -6

  const filter = new Tone.Filter({ type: 'lowpass', rolloff: -24, frequency: 1400, Q: 0.7 })
  // Срез низов: пэд не должен лезть в зону баса. Иначе его приседание
  // от sidechain на каждой доле слышно как провал баса
  const lowCut = new Tone.Filter({ type: 'highpass', rolloff: -24, frequency: 220, Q: 0.7 })
  const widener = new Tone.StereoWidener({ width: 0.6 })

  synth.chain(filter, lowCut, widener, channel)

  const hits = createHitLog()
  let lastSpread = 30

  const params = {
    cutoff: {
      min: 200,
      max: 6000,
      curve: 'exp',
      value: 1400,
      apply: (v, time) => filter.frequency.linearRampToValueAtTime(v, time)
    },
    // Расстройка голосов, центы. Меняем только заметные сдвиги:
    // set() у полифонического синта обходит все голоса
    detune: {
      min: 0,
      max: 70,
      value: 30,
      apply: (v) => {
        if (Math.abs(v - lastSpread) < 1) return
        lastSpread = v
        synth.set({ oscillator: { spread: v } })
      }
    },
    // Срез низов пэда, Гц
    lowCut: {
      min: 40,
      max: 800,
      curve: 'exp',
      value: 220,
      apply: (v, time) => lowCut.frequency.linearRampToValueAtTime(v, time)
    },
    width: {
      min: 0,
      max: 1,
      value: 0.6,
      apply: (v, time) => widener.width.linearRampToValueAtTime(v, time)
    },
    attack: {
      min: 0.01,
      max: 4,
      curve: 'exp',
      value: 0.8,
      apply: (v) => {
        state.attack = v
        synth.set({ envelope: { attack: v } })
      }
    },
    release: {
      min: 0.1,
      max: 8,
      curve: 'exp',
      value: 2.5,
      apply: (v) => {
        state.release = v
        synth.set({ envelope: { release: v } })
      }
    }
  }

  function trigger(time, { velocity = 0.6, notes, duration }) {
    const frequencies = notes.map((note) => Tone.Frequency(note, 'midi').toFrequency())
    synth.triggerAttackRelease(frequencies, duration, time, velocity)
    hits.add(time)
  }

  return { params, trigger, hits }
}

export { createPad }
