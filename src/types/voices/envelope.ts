import type * as Tone from 'tone'

import type { HitLog } from '../define.ts'

// Огибающие как автоматизация параметров Tone на точное время удара.
// cancelAndHoldAtTime не даёт щелчков при повторном ударе поверх хвоста.

type Percussive = { peak: number; attack?: number; decay: number }
type Gated = { peak: number; attack?: number; hold: number; release?: number }

const FLOOR = 0.0001

// Удар: быстрая атака и экспоненциальное затухание
function percussive(param: Tone.Param<'gain'>, time: number, { peak, attack = 0.001, decay }: Percussive) {
  param.cancelAndHoldAtTime(time)
  param.linearRampToValueAtTime(peak, time + attack)
  param.exponentialRampToValueAtTime(FLOOR, time + attack + decay)
  param.linearRampToValueAtTime(0, time + attack + decay + 0.005)
}

// Нота: атака, удержание на время gate, короткий релиз
function gated(param: Tone.Param<'gain'>, time: number, { peak, attack = 0.002, hold, release = 0.02 }: Gated) {
  param.cancelAndHoldAtTime(time)
  param.linearRampToValueAtTime(peak, time + attack)
  param.setValueAtTime(peak, time + attack + hold)
  param.linearRampToValueAtTime(0, time + attack + hold + release)
}

// Удалить узлы удара, когда осциллятор доиграл. В офлайн-рендере (замер
// громкости) часы Tone проходят раньше самого звука, и удаление вырезало бы
// удар из записи — там узлы уходят вместе с контекстом
function disposeAfter(source: Tone.Oscillator, ...nodes: Tone.ToneAudioNode[]) {
  if (source.context.isOffline) return
  source.onstop = () => [source, ...nodes].forEach((node) => node.dispose())
}

// Журнал ударов: интерфейс по нему подсвечивает голос в слышимый момент
function createHitLog(size = 16): HitLog {
  const times = new Array<number>(size).fill(-Infinity)
  let head = 0

  return {
    add(time) {
      times[head] = time
      head = (head + 1) % size
    },

    // Последний удар не позже time
    last(time) {
      let best = -Infinity

      for (let i = 0; i < size; i++) {
        if (times[i] <= time && times[i] > best) best = times[i]
      }

      return best
    }
  }
}

export { percussive, gated, disposeAfter, createHitLog }
