import * as Tone from 'tone'

import { createClock } from './clock.js'
import { createStructure } from './structure.js'
import { createHistory } from './history.js'
import { createParamRegistry, mapNormalized } from './params.js'
import { createModulator } from './mod/index.js'
import { validatePatch } from './validate.js'

// Движок модуляции.
//
// На каждом тике управляющей частоты (по умолчанию 64-я нота, ~39 раз в секунду
// при 145 BPM) движок, опережая звук на lookAhead планировщика:
//   1. вычисляет все модуляторы в порядке зависимостей,
//   2. складывает связи в нормированные значения целей (0…1),
//   3. планирует изменения параметров на точное время тика,
//   4. кладёт кадр в историю, откуда его берёт интерфейс в слышимый момент.
//
// Так у звука, картинки и логики один источник правды.

const VIRTUAL_BASE = 0.5

function clamp01(value) {
  return value < 0 ? 0 : value > 1 ? 1 : value
}

function contribution(route, value) {
  return route.mode === 'uni'
    ? route.amount * value
    : route.amount * (value * 2 - 1)
}

// Порядок вычисления: источник раньше зависимого (алгоритм Кана,
// при равенстве сохраняется порядок объявления в патче)
function sortModulators(modulators, routes) {
  const ids = modulators.map((m) => m.id)
  const dependencies = new Map(ids.map((id) => [id, new Set()]))

  modulators.forEach((m) => {
    ;(m.impl.sources ?? []).forEach((source) => {
      dependencies.get(m.id).add(source)
    })
  })

  routes.forEach((route) => {
    const [target] = route.to.split('.')
    if (dependencies.has(target)) dependencies.get(target).add(route.from)
  })

  const sorted = []
  const done = new Set()

  while (sorted.length < ids.length) {
    const next = ids.find(
      (id) =>
        !done.has(id) && [...dependencies.get(id)].every((d) => done.has(d))
    )

    if (!next) {
      const stuck = ids.filter((id) => !done.has(id))
      throw new Error(`Петля модуляции между: ${stuck.join(', ')}`)
    }

    done.add(next)
    sorted.push(modulators.find((m) => m.id === next))
  }

  return sorted
}

function createEngine(patch, options = {}) {
  const { errors, warnings } = validatePatch(patch)
  warnings.forEach((w) => console.warn(`[patch ${patch.meta?.id}] ${w}`))

  if (errors.length) {
    throw new Error(
      `Патч ${patch.meta?.id} с ошибками:\n` + errors.map((e) => `— ${e}`).join('\n')
    )
  }

  const seed = options.seed ?? patch.meta.seed ?? 1
  const controlRate = patch.engine?.controlRate ?? '64n'

  const clock = createClock({ bpm: patch.meta.bpm })
  const structure = createStructure(patch.structure)
  const params = createParamRegistry()
  const history = createHistory()

  const modulators = patch.modulators.map((spec) => ({
    id: spec.id,
    spec,
    impl: createModulator(spec, { seed })
  }))

  const modulatorById = new Map(modulators.map((m) => [m.id, m]))
  const order = sortModulators(modulators, patch.routes)

  // Связи на параметры модуляторов (метамодуляция) и на внешние цели
  const modRoutes = new Map(modulators.map((m) => [m.id, {}]))
  const targetRoutes = new Map()

  patch.routes.forEach((route) => {
    const [owner, param] = route.to.split('.')
    const modulator = modulatorById.get(owner)

    if (modulator) {
      if (!(param in modulator.impl.params)) {
        throw new Error(`${route.to}: у модулятора ${owner} нет параметра ${param}`)
      }

      const byParam = modRoutes.get(owner)
      byParam[param] = byParam[param] ?? []
      byParam[param].push(route)
    } else {
      if (!targetRoutes.has(route.to)) targetRoutes.set(route.to, [])
      targetRoutes.get(route.to).push(route)
    }
  })

  const targetPaths = [...targetRoutes.keys()]
  const missingWarned = new Set()

  let tickId = null
  let running = false

  function tick(time) {
    // Тик, запланированный до остановки, не должен оживить историю
    if (!running) return

    const bars = clock.barsAt(time)
    const values = {}
    const frame = {
      time,
      bars,
      structure: structure.at(bars),
      values,
      phases: {},
      gates: {},
      extras: {},
      modParams: {},
      targets: {}
    }

    // 1. Модуляторы
    order.forEach(({ id, impl }) => {
      const resolved = {}
      const routesByParam = modRoutes.get(id)

      Object.entries(impl.params).forEach(([param, base]) => {
        let norm = base
        ;(routesByParam[param] ?? []).forEach((route) => {
          norm += contribution(route, values[route.from])
        })
        resolved[param] = clamp01(norm)
      })

      const { value, phase, gate, ...extra } = impl.compute(
        bars,
        resolved,
        values,
        time
      )

      values[id] = value
      frame.phases[id] = phase
      frame.gates[id] = gate ?? 0
      frame.extras[id] = extra
      frame.modParams[id] = resolved
    })

    // 2–3. Внешние цели
    targetPaths.forEach((path) => {
      const param = params.get(path)
      let norm = param ? param.base : VIRTUAL_BASE

      targetRoutes.get(path).forEach((route) => {
        norm += contribution(route, values[route.from])
      })

      norm = clamp01(norm)

      if (param) {
        const real = mapNormalized(norm, param)
        param.apply(real, time)
        frame.targets[path] = { norm, real, virtual: false }
      } else {
        // Голос ещё не существует: значение считается, но никуда не уходит
        frame.targets[path] = { norm, real: null, virtual: true }

        if (!missingWarned.has(path)) {
          missingWarned.add(path)
          console.info(`[engine] цель ${path} пока виртуальная (нет голоса)`)
        }
      }
    })

    // 4. История для интерфейса
    history.push(frame)
  }

  async function start() {
    if (running) return

    await Tone.start()

    if (tickId === null) {
      tickId = clock.repeat(tick, controlRate)
    }

    running = true
    clock.start()
  }

  function stop() {
    if (!running) return

    running = false
    clock.stop()
    history.clear()
    modulators.forEach((m) => m.impl.reset())
  }

  // Кадр, который слышно сейчас
  function currentFrame() {
    if (!running) return null
    return history.at(clock.audibleTime())
  }

  return {
    patch,
    seed,
    clock,
    structure,
    params,
    modulators: modulators.map(({ id, spec }) => ({ id, spec })),
    targetPaths,
    start,
    stop,
    isRunning: () => running,
    frameAt: history.at,
    currentFrame
  }
}

export { createEngine }
