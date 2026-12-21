import type { ParticipationSpec } from '../schema/form.ts'

// Участие зрителя: вмешаться можно, переписать высказывание — нет.
//
// patch.participation: {
//   controls: {
//     'tide.depth': { range: [-0.6, 0], returnBars: 8 }   // путь 'модуль.параметр'
//   },
//   events: {
//     birds: { cooldown: 1, note: { low: 'C6', high: 'G7' } } // голос, пауза в тактах
//   }
// }
//
// Касание сдвигает нормированный параметр внутри авторского диапазона range.
// Пока зритель держит — сдвиг стоит; после отпускания плавно возвращается
// к нулю за returnBars тактов: замысел автора тянет назад.
// События (птица, зип…) — с паузой cooldown, чтобы их нельзя было «заспамить».

// Касание: сдвиг параметра, держит ли зритель, когда отпустил (такт)
type Touch = { offset: number; holding: boolean; releasedAt: number; amount: number }

function createParticipation(spec: ParticipationSpec = {}) {
  const controls = spec.controls ?? {}
  const events = spec.events ?? {}

  const states: Record<string, Touch> = {}
  const lastEvent: Record<string, number> = {}

  // amount −1…1 → сдвиг внутри range: вверх к range[1], вниз к range[0]
  function set(path: string, amount: number, bars: number) {
    const control = controls[path]
    if (!control) return

    const [low, high] = control.range
    const clamped = Math.max(-1, Math.min(1, amount))
    const offset = clamped >= 0 ? clamped * high : -clamped * low

    states[path] = { offset, holding: true, releasedAt: bars, amount: clamped }
  }

  function release(path: string, bars: number) {
    const state = states[path]
    if (!state || !state.holding) return
    state.holding = false
    state.releasedAt = bars
  }

  function offsetAt(path: string, bars: number): number {
    const state = states[path]
    if (!state) return 0
    if (state.holding) return state.offset

    const returnBars = controls[path]?.returnBars ?? 8
    const t = (bars - state.releasedAt) / returnBars

    if (t >= 1) {
      delete states[path]
      return 0
    }

    // Мягкий возврат по косинусу
    return state.offset * (0.5 + 0.5 * Math.cos(Math.PI * Math.max(0, t)))
  }

  // Можно ли сейчас запустить событие голоса
  function claimEvent(voiceId: string, bars: number): boolean {
    const event = events[voiceId]
    if (!event) return false

    const last = lastEvent[voiceId]
    if (last !== undefined && bars - last < (event.cooldown ?? 1)) return false

    lastEvent[voiceId] = bars
    return true
  }

  function reset() {
    Object.keys(states).forEach((key) => delete states[key])
    Object.keys(lastEvent).forEach((key) => delete lastEvent[key])
  }

  return {
    controls,
    events,
    paths: Object.keys(controls),
    set,
    release,
    offsetAt,
    claimEvent,
    isHolding: (path: string) => Boolean(states[path]?.holding),
    reset
  }
}

export type Participation = ReturnType<typeof createParticipation>

export { createParticipation }
