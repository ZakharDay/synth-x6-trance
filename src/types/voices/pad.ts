import * as Tone from 'tone'

import { createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Пэд: тёплый аккорд из «толстых» пил, медленная атака и длинный хвост.
// «Плавный рандом» (drift) двигает расстройку и ширину — тёплый ночной воздух.

// Голоса пэда: по три расстроенные пилы и огибающей на ноту. Созданы заранее
// и звучат всегда, ноту открывает только огибающая. Tone.PolySynth для каждой
// ноты собирает осцилляторы заново, это около 2 мс на штуку: аккорд на каждый
// такт задерживал планировщик, и звук прерывался. Девяти голосов хватает на
// трезвучие в такт с хвостами двух предыдущих.
const VOICES = 9

function createPad({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const mix = new Tone.Volume(-6)
  const voices = Array.from({ length: VOICES }, () => {
    const osc = new Tone.FatOscillator({ type: 'sawtooth', count: 3, spread: 30 }).start()
    const envelope = new Tone.AmplitudeEnvelope({ attack: 0.8, decay: 0.6, sustain: 0.8, release: 2.5 })
    osc.chain(envelope, mix)
    // freeAt — когда отзвучит последняя нота
    return { osc, envelope, freeAt: 0 }
  })

  const filter = new Tone.Filter({ type: 'lowpass', rolloff: -24, frequency: 1400, Q: 0.7 })
  // Срез низов: пэд не должен лезть в зону баса. Иначе его приседание
  // от sidechain на каждой доле слышно как провал баса
  const lowCut = new Tone.Filter({ type: 'highpass', rolloff: -24, frequency: 220, Q: 0.7 })
  const widener = new Tone.StereoWidener({ width: 0.6 })

  mix.chain(filter, lowCut, widener, channel)

  const hits = createHitLog()
  let lastSpread = 30

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    cutoff: (v, time) => filter.frequency.linearRampToValueAtTime(v, time),
    detune: (v) => {
      if (Math.abs(v - lastSpread) < 1) return
      lastSpread = v
      voices.forEach(({ osc }) => (osc.spread = v))
    },
    lowCut: (v, time) => lowCut.frequency.linearRampToValueAtTime(v, time),
    width: (v, time) => widener.width.linearRampToValueAtTime(v, time),
    attack: (v) => {
      state.attack = v
      voices.forEach(({ envelope }) => (envelope.attack = v))
    },
    release: (v) => {
      state.release = v
      voices.forEach(({ envelope }) => (envelope.release = v))
    }
  }

  function trigger(time: number, { velocity = 0.6, notes = [], duration = 0.2 }: VoiceEvent) {
    notes.forEach((note) => {
      // Свободный голос, а если все заняты — тот, что отзвучит раньше других
      const voice = voices.reduce((best, next) => (next.freeAt < best.freeAt ? next : best))
      voice.freeAt = time + duration + state.release
      voice.osc.frequency.setValueAtTime(Tone.Frequency(note, 'midi').toFrequency(), time)
      voice.envelope.triggerAttackRelease(duration, time, velocity)
    })
    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'pad',
  describe: 'Пэд: тёплый аккорд из «толстых» пил, медленная атака и длинный хвост. «Плавный рандом» (drift) двигает расстройку и ширину — тёплый ночной воздух.',
  params: {
    cutoff: { min: 200, max: 6000, curve: 'exp', default: 1400, describe: 'Срез фильтра, Гц' },
    detune: { min: 0, max: 70, default: 30, describe: 'Расстройка голосов, центы. Меняем только заметные сдвиги: правка обходит все осцилляторы пэда' },
    lowCut: { min: 40, max: 800, curve: 'exp', default: 220, describe: 'Срез низов пэда, Гц' },
    width: { min: 0, max: 1, default: 0.6, describe: 'Ширина стерео' },
    attack: { min: 0.01, max: 4, curve: 'exp', default: 0.8, describe: 'Атака, с' },
    release: { min: 0.1, max: 8, curve: 'exp', default: 2.5, describe: 'Затухание после аккорда, с' }
  },
  create: createPad
})
