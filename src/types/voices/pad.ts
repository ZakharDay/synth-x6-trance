import * as Tone from 'tone'

import { createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Пэд: тёплый аккорд из «толстых» пил, медленная атака и длинный хвост.
// «Плавный рандом» (drift) двигает расстройку и ширину — тёплый ночной воздух.

function createPad({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const synth = new Tone.PolySynth(Tone.Synth, {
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

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    cutoff: (v, time) => filter.frequency.linearRampToValueAtTime(v, time),
    detune: (v) => {
      if (Math.abs(v - lastSpread) < 1) return
      lastSpread = v
      synth.set({ oscillator: { spread: v } })
    },
    lowCut: (v, time) => lowCut.frequency.linearRampToValueAtTime(v, time),
    width: (v, time) => widener.width.linearRampToValueAtTime(v, time),
    attack: (v) => {
      state.attack = v
      synth.set({ envelope: { attack: v } })
    },
    release: (v) => {
      state.release = v
      synth.set({ envelope: { release: v } })
    }
  }

  function trigger(time: number, { velocity = 0.6, notes = [], duration = 0.2 }: VoiceEvent) {
    const frequencies = notes.map((note) => Tone.Frequency(note, 'midi').toFrequency())
    synth.triggerAttackRelease(frequencies, duration, time, velocity)
    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'pad',
  describe: 'Пэд: тёплый аккорд из «толстых» пил, медленная атака и длинный хвост. «Плавный рандом» (drift) двигает расстройку и ширину — тёплый ночной воздух.',
  params: {
    cutoff: { min: 200, max: 6000, curve: 'exp', default: 1400, describe: 'Срез фильтра, Гц' },
    detune: { min: 0, max: 70, default: 30, describe: 'Расстройка голосов, центы. Меняем только заметные сдвиги: set() у полифонического синта обходит все голоса' },
    lowCut: { min: 40, max: 800, curve: 'exp', default: 220, describe: 'Срез низов пэда, Гц' },
    width: { min: 0, max: 1, default: 0.6, describe: 'Ширина стерео' },
    attack: { min: 0.01, max: 4, curve: 'exp', default: 0.8, describe: 'Атака, с' },
    release: { min: 0.1, max: 8, curve: 'exp', default: 2.5, describe: 'Затухание после аккорда, с' }
  },
  create: createPad
})
