import * as Tone from 'tone'

// Часы сущности. Единица музыкального времени во всём движке — такт (bar),
// дробное число от старта транспорта: 0.25 — вторая доля, 1/16 — шестнадцатая.

const BEATS_PER_BAR = 4
const STEPS_PER_BAR = 16

// Насколько вперёд планируется звук, с. Это запас на подвисания страницы:
// если она занята дольше, ноты опаздывают и звук рвётся. Больше запас —
// позже слышны касания и правки в секвенсоре.
const LOOK_AHEAD = 0.2
// Как часто просыпается планировщик, с
const UPDATE_INTERVAL = 0.05

function createClock({ bpm }: { bpm: number }) {
  // Офлайн-рендер (замер громкости) идёт по своим часам, запас ему не нужен
  const context = Tone.getContext()
  if (!context.isOffline) {
    context.lookAhead = LOOK_AHEAD
    // Tone при смене запаса меняет и частоту, поэтому задаём её после
    if (context instanceof Tone.Context) context.updateInterval = UPDATE_INTERVAL
  }

  const transport = Tone.getTransport()
  transport.bpm.value = bpm
  transport.timeSignature = BEATS_PER_BAR

  const ticksPerBar = transport.PPQ * BEATS_PER_BAR

  // Такт в момент времени аудиоконтекста `time`
  function barsAt(time: number) {
    return transport.getTicksAtTime(time) / ticksPerBar
  }

  // Время аудиоконтекста, которое слышно прямо сейчас (без lookAhead).
  // По нему рисуется интерфейс, чтобы картинка совпадала со звуком.
  function audibleTime() {
    return Tone.immediate()
  }

  function barsToSeconds(bars: number) {
    return (bars * BEATS_PER_BAR * 60) / transport.bpm.value
  }

  // Повторяющийся вызов на сетке транспорта.
  // `interval` — в нотации Tone ('64n', '16n', '1m').
  function repeat(callback: (time: number) => void, interval: string) {
    return transport.scheduleRepeat(callback, interval, 0)
  }

  function start() {
    // Небольшой запас, чтобы первый тик успел запланироваться
    transport.start('+0.1')
  }

  function stop() {
    transport.stop()
    transport.position = 0
  }

  // Перейти на такт (только для отладки: зритель форму не двигает)
  function seek(bars: number) {
    transport.ticks = Math.round(bars * ticksPerBar)
  }

  function clear(id: number) {
    transport.clear(id)
  }

  return {
    transport,
    barsAt,
    audibleTime,
    barsToSeconds,
    repeat,
    clear,
    seek,
    start,
    stop
  }
}

// Позиция в привычном виде: такт, доля, шестнадцатая (с единицы)
function describePosition(bars: number) {
  const whole = Math.floor(bars)
  const inBar = bars - whole

  return {
    bar: whole + 1,
    beat: Math.floor(inBar * BEATS_PER_BAR) + 1,
    step: (Math.floor(inBar * STEPS_PER_BAR) % 4) + 1
  }
}

export type Clock = ReturnType<typeof createClock>
// Счёт времени без транспорта — всё, что нужно секвенсору, дирижёру и голосам
export type BarClock = Pick<Clock, 'barsAt' | 'barsToSeconds'>

export { createClock, describePosition, BEATS_PER_BAR, STEPS_PER_BAR }
