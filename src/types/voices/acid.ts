import * as Tone from 'tone'

import { gated, createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Acid в духе TB-303: пила → резонансный ФНЧ 24 дБ/окт с огибающей на ноту,
// акценты (ярче и громче), глайды между нотами, лёгкий перегруз.
// Огибающая фильтра прибавляется к базовому срезу (acid.cutoff), поэтому
// медленная модуляция среза и быстрая огибающая не мешают друг другу.

function createAcid({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const osc = new Tone.Oscillator({ type: 'sawtooth', frequency: 130 }).start()
  const filter = new Tone.Filter({ type: 'lowpass', rolloff: -24, frequency: 500, Q: 8 })

  const filterEnv = new Tone.Signal(0)
  const filterEnvDepth = new Tone.Gain(2000)
  filterEnv.chain(filterEnvDepth, filter.frequency)

  const drive = new Tone.Distortion({ distortion: 0.3, oversample: '2x' })
  const amp = new Tone.Gain(0)

  osc.chain(filter, drive, amp, channel)

  const hits = createHitLog()

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    cutoff: (v, time) => filter.frequency.linearRampToValueAtTime(v, time),
    resonance: (v, time) => filter.Q.linearRampToValueAtTime(v, time),
    envAmount: (v, time) => filterEnvDepth.gain.linearRampToValueAtTime(v, time),
    envDecay: (v) => (state.envDecay = v),
    accent: (v) => (state.accent = v),
    glide: (v) => (state.glide = v),
    gate: (v) => (state.gate = v),
    drive: (v) => (drive.distortion = v),
    pan: (v, time) => channel.pan.linearRampToValueAtTime(v, time)
  }

  function trigger(time: number, { velocity = 0.7, note = 60, accent, slide, slideIn, duration = 0.2 }: VoiceEvent) {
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

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'acid',
  describe: 'Acid в духе TB-303: пила → резонансный ФНЧ 24 дБ/окт с огибающей на ноту, акценты (ярче и громче), глайды между нотами, лёгкий перегруз. Огибающая фильтра прибавляется к базовому срезу (acid.cutoff), поэтому медленная модуляция среза и быстрая огибающая не мешают друг другу.',
  params: {
    cutoff: { min: 100, max: 5000, curve: 'exp', default: 500, describe: 'Базовый срез фильтра, Гц' },
    resonance: { min: 1, max: 22, curve: 'exp', default: 9, describe: 'Резонанс фильтра: выше — «квакает» сильнее' },
    envAmount: { min: 0, max: 6000, default: 2200, describe: 'Насколько огибающая открывает фильтр, Гц' },
    envDecay: { min: 0.03, max: 0.6, curve: 'exp', default: 0.16, describe: 'Затухание огибающей фильтра, с' },
    accent: { min: 0, max: 1, default: 0.6, describe: 'Насколько акцент ярче обычной ноты' },
    glide: { min: 0.01, max: 0.2, curve: 'exp', default: 0.06, describe: 'Время глайда, с' },
    gate: { min: 0.2, max: 1, default: 0.55, describe: 'Длина ноты в долях её длительности' },
    drive: { min: 0, max: 1, default: 0.3, describe: 'Перегруз' },
    pan: { min: -1, max: 1, default: 0, describe: 'Панорама: −1 слева, 1 справа' }
  },
  create: createAcid
})
