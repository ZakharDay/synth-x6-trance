import * as Tone from 'tone'

import { hash01 } from '../../engine/random.ts'
import { createHitLog, percussive } from './envelope.ts'
import { createLofi } from './lofi.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Сервопривод: мотор разгоняется, держит обороты и тормозит, а в конце
// щёлкает в упор. Длина ноты — сколько он едет.

function createServo({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const motorA = new Tone.Oscillator({ type: 'sawtooth', frequency: 200 }).start()
  const motorB = new Tone.Oscillator({ type: 'square', frequency: 300 }).start()
  const motorMix = new Tone.Gain(0.35)
  motorA.connect(motorMix)
  motorB.connect(motorMix)

  // Зубья шестерни: громкость дрожит с частотой, которая едет за мотором
  const teeth = new Tone.Oscillator({ type: 'square', frequency: 30 }).start()
  const teethDepth = new Tone.Gain(0.4)
  const gear = new Tone.Gain(0.6)
  teeth.chain(teethDepth, gear.gain)

  const formant = new Tone.Filter({ type: 'bandpass', frequency: 1400, Q: 1.6 })
  const amp = new Tone.Gain(0)
  const lofi = createLofi(9, 2.5)
  motorMix.chain(gear, formant, lofi, amp, channel)

  const noise = new Tone.Noise('white').start()
  const stop = new Tone.Filter({ type: 'bandpass', frequency: 2200, Q: 1.2 })
  const stopGain = new Tone.Gain(0)
  noise.chain(stop, stopGain, channel)

  // Вес механизма: низкий толчок, когда он трогается и когда упирается
  const weight = new Tone.Oscillator({ type: 'sine', frequency: 60 }).start()
  const weightGain = new Tone.Gain(0)
  weight.chain(weightGain, channel)

  const hits = createHitLog()

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    travel: (v) => (state.travel = v),
    drag: (v) => (state.drag = v),
    gear: (v) => (state.gear = v),
    stop: (v) => (state.stop = v),
    thud: (v) => (state.thud = v),
    tone: (v, time) => formant.frequency.linearRampToValueAtTime(v, time)
  }

  // Обороты: разгон, ровный ход, торможение. Чем больше тягучесть, тем дольше
  // мотор преодолевает сопротивление: ровного хода почти не остаётся
  function drive(param: Tone.Signal<'frequency'>, from: number, to: number, time: number, duration: number) {
    param.cancelAndHoldAtTime(time)
    param.setValueAtTime(from, time)
    param.exponentialRampToValueAtTime(to, time + duration * (0.2 + 0.5 * state.drag))
    param.setValueAtTime(to, time + duration * 0.8)
    param.exponentialRampToValueAtTime(from * 0.8, time + duration)
  }

  function thump(time: number, peak: number) {
    weight.frequency.cancelAndHoldAtTime(time)
    weight.frequency.setValueAtTime(190, time)
    weight.frequency.exponentialRampToValueAtTime(62, time + 0.045)
    percussive(weightGain.gain, time, { peak, decay: 0.15 })
  }

  function trigger(time: number, { velocity = 1, note = 57, duration = 0.4 }: VoiceEvent) {
    const base = Tone.Frequency(note, 'midi').toFrequency()
    const length = Math.max(0.12, duration)
    // Одни приводы разгоняются вверх, другие оседают вниз
    const up = hash01(note, 3) > 0.35
    const top = base * (up ? 1 + state.travel : 1 / (1 + state.travel))

    drive(motorA.frequency, base, top, time, length)
    drive(motorB.frequency, base * 1.51, top * 1.51, time, length)
    drive(teeth.frequency, state.gear, state.gear * (up ? 1.8 : 0.6), time, length)

    // Вязкий мотор вползает и оседает, лёгкий включается сразу
    const edge = Math.min(length * 0.3, 0.012 + 0.1 * state.drag)
    amp.gain.cancelAndHoldAtTime(time)
    amp.gain.linearRampToValueAtTime(velocity * 0.7, time + edge)
    amp.gain.setValueAtTime(velocity * 0.7, time + length - edge)
    amp.gain.linearRampToValueAtTime(0, time + length)

    percussive(stopGain.gain, time + length, { peak: velocity * state.stop, decay: 0.03 })
    if (state.thud > 0) {
      thump(time, velocity * state.thud * 0.6)
      thump(time + length, velocity * state.thud)
    }

    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'servo',
  describe: 'Сервопривод: мотор разгоняется, держит обороты, тормозит и щёлкает в упор. Жужжит зубьями шестерни, звук грубо округлён, как в старых играх. Длина ноты — сколько он едет, нота — размер мотора и направление хода.',
  params: {
    travel: { min: 0, max: 2, default: 0.7, describe: 'Насколько меняются обороты за ход, доля частоты' },
    drag: { min: 0, max: 1, default: 0.3, describe: 'Тягучесть: 0 — мотор лёгкий и бодрый, 1 — идёт тяжело, как через густое масло' },
    gear: { min: 5, max: 90, curve: 'exp', default: 32, describe: 'Частота зубьев шестерни, Гц' },
    stop: { min: 0, max: 1, default: 0.5, describe: 'Громкость щелчка в упор' },
    thud: { min: 0, max: 1, default: 0, describe: 'Вес: низкий толчок, когда мотор трогается и когда упирается' },
    tone: { min: 300, max: 6000, curve: 'exp', default: 1400, describe: 'Яркость мотора, Гц' }
  },
  create: createServo
})
