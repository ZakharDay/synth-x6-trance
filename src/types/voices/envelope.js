// Огибающие как автоматизация параметров Tone на точное время удара.
// cancelAndHoldAtTime не даёт щелчков при повторном ударе поверх хвоста.

const FLOOR = 0.0001

// Удар: быстрая атака и экспоненциальное затухание
function percussive(param, time, { peak, attack = 0.001, decay }) {
  param.cancelAndHoldAtTime(time)
  param.linearRampToValueAtTime(peak, time + attack)
  param.exponentialRampToValueAtTime(FLOOR, time + attack + decay)
  param.linearRampToValueAtTime(0, time + attack + decay + 0.005)
}

// Нота: атака, удержание на время gate, короткий релиз
function gated(param, time, { peak, attack = 0.002, hold, release = 0.02 }) {
  param.cancelAndHoldAtTime(time)
  param.linearRampToValueAtTime(peak, time + attack)
  param.setValueAtTime(peak, time + attack + hold)
  param.linearRampToValueAtTime(0, time + attack + hold + release)
}

// Журнал ударов: интерфейс по нему подсвечивает голос в слышимый момент
function createHitLog(size = 16) {
  const times = new Array(size).fill(-Infinity)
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

export { percussive, gated, createHitLog }
