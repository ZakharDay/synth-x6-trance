import * as Tone from 'tone'

import { createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Лид: goa-лид. Две слегка расстроенные пилы и квадрат на октаву
// выше → резонансный ФНЧ 24 дБ/окт с хлёсткой огибающей на ноту →
// перегруз после фильтра (с высоким резонансом и drive — «визжит») → срез низов.
// Между нотами — глайды, на длинных нотах раскрывается вибрато.
// Огибающая фильтра прибавляется к базовому срезу, который ведёт энергия цикла.

function createLead({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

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

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    cutoff: (v, time) => filter.frequency.linearRampToValueAtTime(v, time),
    resonance: (v, time) => filter.Q.linearRampToValueAtTime(v, time),
    envAmount: (v, time) => filterEnvDepth.gain.linearRampToValueAtTime(v, time),
    envDecay: (v) => (state.envDecay = v),
    drive: (v) => {
      if (Math.abs(v - lastDrive) < 0.02) return
      lastDrive = v
      drive.distortion = v
    },
    edge: (v, time) => squareGain.gain.linearRampToValueAtTime(v, time),
    glide: (v) => (state.glide = v),
    vibrato: (v) => (state.vibrato = v),
    attack: (v) => (state.attack = v),
    release: (v) => (state.release = v)
  }

  function trigger(time: number, { velocity = 0.8, note = 60, duration = 0.2, slide, slideIn }: VoiceEvent) {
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

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'lead',
  describe: 'Лид: goa-лид. Две слегка расстроенные пилы и квадрат на октаву выше → резонансный ФНЧ 24 дБ/окт с хлёсткой огибающей на ноту → перегруз после фильтра (с высоким резонансом и drive — «визжит») → срез низов. Между нотами — глайды, на длинных нотах раскрывается вибрато. Огибающая фильтра прибавляется к базовому срезу, который ведёт энергия цикла.',
  params: {
    cutoff: { min: 150, max: 6000, curve: 'exp', default: 900, describe: 'Базовый срез фильтра, Гц' },
    resonance: { min: 1, max: 25, curve: 'exp', default: 12, describe: 'Резонанс фильтра' },
    envAmount: { min: 0, max: 8000, default: 3500, describe: 'Насколько огибающая открывает фильтр, Гц' },
    envDecay: { min: 0.03, max: 1, curve: 'exp', default: 0.22, describe: 'Затухание огибающей фильтра, с' },
    drive: { min: 0, max: 1, default: 0.45, describe: 'Перегруз после фильтра. Кривая шейпера пересчитывается при изменении, поэтому игнорируем мелкие сдвиги' },
    edge: { min: 0, max: 0.5, default: 0.12, describe: 'Доля квадрата на октаву выше — «свист» поверх пил' },
    glide: { min: 0.01, max: 0.3, curve: 'exp', default: 0.07, describe: 'Время глайда, с' },
    vibrato: { min: 0, max: 60, default: 14, describe: 'Глубина вибрато на длинных нотах, центы' },
    attack: { min: 0.002, max: 0.2, curve: 'exp', default: 0.004, describe: 'Атака, с' },
    release: { min: 0.02, max: 1, curve: 'exp', default: 0.12, describe: 'Затухание после ноты, с' }
  },
  create: createLead
})
