import { noteToMidi, quantize, type NoteRange } from './music.ts'
import { mapNormalized, type ParamRegistry } from './params.ts'
import type { Participation } from './participation.ts'
import type { Position } from './structure.ts'
import { createModulator, type Modulator } from '../types/modulators/index.ts'
import type { VoiceEvent } from '../types/define.ts'
import type { ModulatorSpec, RouteSpec } from '../schema/modulators.ts'
import type { PatchData } from '../schema/patch.ts'

// Расчёт модуляции — чистая логика без звука. Ею пользуются и движок, и
// инструменты (src/tools/simulate.ts), поэтому осмотр патча совпадает с тем,
// что играет. На каждом тике:
//   1. вычисляет все модуляторы в порядке зависимостей,
//   2. складывает связи в нормированные значения целей (0…1),
//   3. переводит их в реальные единицы.

const VIRTUAL_BASE = 0.5

type Values = Record<string, number>
type EngineModulator = { id: string; spec: ModulatorSpec; impl: Modulator }

// Значение цели связи: norm — 0…1, real — в реальных единицах
// (null — цели в звуке ещё нет)
export type TargetValue = { norm: number; real: number | null; virtual: boolean }

// Кадр модуляции: всё, что движок посчитал на одном тике. Ключи — id
// модуляторов или пути параметров
export type Frame = {
  time: number
  bars: number
  structure: Position
  values: Values
  phases: Values
  gates: Values
  // Событие началось в этом тике
  triggers: Record<string, boolean>
  // Подробности модулятора: биты, число ударов, Гц
  extras: Record<string, { bits?: number[]; pulses?: number; hz?: number; speed?: number }>
  modParams: Record<string, Values>
  targets: Record<string, TargetValue>
  participation: Values
}

// Триггер, готовый к запуску
type Trigger = { from: string; to: string; velocity: number; note: { source: string; scale: NoteRange } | null }

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value
}

function contribution(route: RouteSpec, value: number): number {
  return route.mode === 'uni'
    ? route.amount * value
    : route.amount * (value * 2 - 1)
}

// Путь 'модуль.параметр' → [модуль, параметр]; форму проверила схема
function splitPath(path: string): [string, string] {
  return path.split('.') as [string, string]
}

// Порядок вычисления: источник раньше зависимого (алгоритм Кана,
// при равенстве сохраняется порядок объявления в патче)
function sortModulators(modulators: EngineModulator[], routes: RouteSpec[]): EngineModulator[] {
  const ids = modulators.map((m) => m.id)
  const dependencies = new Map(ids.map((id) => [id, new Set<string>()]))

  modulators.forEach((m) => {
    ;(m.impl.sources ?? []).forEach((source) => {
      dependencies.get(m.id)?.add(source)
    })
  })

  routes.forEach((route) => {
    dependencies.get(splitPath(route.to)[0])?.add(route.from)
  })

  const sorted: EngineModulator[] = []
  const done = new Set<string>()

  while (sorted.length < ids.length) {
    const next = modulators.find(
      ({ id }) => !done.has(id) && [...dependencies.get(id)!].every((d) => done.has(d))
    )

    if (!next) {
      const stuck = ids.filter((id) => !done.has(id))
      throw new Error(`Петля модуляции между: ${stuck.join(', ')}`)
    }

    done.add(next.id)
    sorted.push(next)
  }

  return sorted
}

type ModulationOptions = {
  patch: PatchData
  seed: number
  // Реестр параметров голосов и возвратов: диапазоны и авторские значения
  params: ParamRegistry
  participation: Participation
}

function createModulation({ patch, seed, params, participation }: ModulationOptions) {
  const modulators = patch.modulators.map((spec): EngineModulator => ({
    id: spec.id,
    spec,
    impl: createModulator(spec, { seed })
  }))

  const modulatorById = new Map(modulators.map((m) => [m.id, m]))
  const order = sortModulators(modulators, patch.routes)

  // Связи на параметры модуляторов (метамодуляция) и на внешние цели
  const modRoutes = new Map<string, Record<string, RouteSpec[]>>(modulators.map((m) => [m.id, {}]))
  const targetRoutes = new Map<string, RouteSpec[]>()

  patch.routes.forEach((route) => {
    const [owner, param] = splitPath(route.to)
    const modulator = modulatorById.get(owner)

    if (modulator) {
      if (!(param in modulator.impl.params)) {
        throw new Error(`${route.to}: у модулятора ${owner} нет параметра ${param}`)
      }

      const byParam = modRoutes.get(owner)!
      ;(byParam[param] ??= []).push(route)
    } else {
      if (!targetRoutes.has(route.to)) targetRoutes.set(route.to, [])
      targetRoutes.get(route.to)!.push(route)
    }
  })

  // Триггеры: событие модулятора запускает голос.
  // { from: 'birdDice', to: 'birds', velocity?, note?: { source, low, high } }
  // Нота — значение source, квантованное в лад патча в диапазоне [low, high].
  const triggers = (patch.triggers ?? []).map((spec, i): Trigger => {
    const name = `триггер #${i} ${spec.from} → ${spec.to}`

    if (!modulatorById.has(spec.from)) throw new Error(`${name}: нет модулятора ${spec.from}`)
    if (!patch.voices[spec.to]) throw new Error(`${name}: нет голоса ${spec.to}`)

    let note: Trigger['note'] = null

    if (spec.note) {
      if (!modulatorById.has(spec.note.source)) {
        throw new Error(`${name}: нет модулятора ${spec.note.source} для ноты`)
      }

      note = {
        source: spec.note.source,
        scale: {
          root: patch.meta.root,
          scale: patch.meta.scale,
          low: noteToMidi(spec.note.low),
          high: noteToMidi(spec.note.high)
        }
      }
    }

    return { from: spec.from, to: spec.to, velocity: spec.velocity ?? 1, note }
  })

  // Параметры, которых касается зритель, должны применяться каждый тик,
  // даже если на них нет связей
  participation.paths.forEach((path) => {
    const [owner, param] = splitPath(path)
    const modulator = modulatorById.get(owner)

    if (modulator) {
      if (!(param in modulator.impl.params)) {
        console.warn(`[participation] у модулятора ${owner} нет параметра ${param}`)
      }
    } else if (!params.has(path)) {
      console.warn(`[participation] нет параметра ${path}`)
    } else if (!targetRoutes.has(path)) {
      targetRoutes.set(path, [])
    }
  })

  const targetPaths = [...targetRoutes.keys()]
  const missingWarned = new Set<string>()

  // Кадр на момент time (bars — он же в тактах). modulationOn = false —
  // звучат авторские значения, без связей
  function compute(time: number, bars: number, position: Position, modulationOn = true): Frame {
    const values: Values = {}
    const frame: Frame = {
      time,
      bars,
      structure: position,
      values,
      phases: {},
      gates: {},
      extras: {},
      modParams: {},
      targets: {},
      triggers: {},
      participation: {}
    }

    // 1. Модуляторы
    order.forEach(({ id, impl }) => {
      const resolved: Values = {}
      const routesByParam = modRoutes.get(id) ?? {}

      Object.entries(impl.params).forEach(([param, base]) => {
        let norm = base
        ;(routesByParam[param] ?? []).forEach((route) => {
          norm += contribution(route, values[route.from]!)
        })

        const touch = participation.offsetAt(`${id}.${param}`, bars)
        if (touch) frame.participation[`${id}.${param}`] = touch

        resolved[param] = clamp01(norm + touch)
      })

      const { value, phase, gate, trigger, ...extra } = impl.compute(
        bars,
        resolved,
        values,
        time
      )

      values[id] = value
      frame.phases[id] = phase
      frame.gates[id] = gate ?? 0
      frame.triggers[id] = trigger === true
      frame.extras[id] = extra
      frame.modParams[id] = resolved
    })

    // 2–3. Внешние цели
    targetPaths.forEach((path) => {
      const param = params.get(path)
      let norm = param ? param.base : VIRTUAL_BASE

      // С выключенной модуляцией звучат авторские значения
      if (modulationOn) {
        targetRoutes.get(path)?.forEach((route) => {
          norm += contribution(route, values[route.from]!)
        })
      }

      // Касание зрителя работает и при выключенной модуляции
      const touch = participation.offsetAt(path, bars)
      if (touch) frame.participation[path] = touch

      norm = clamp01(norm + touch)

      if (param) {
        const real = mapNormalized(norm, param)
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

    return frame
  }

  // События голосов в этом кадре
  function triggered(frame: Frame): { to: string; event: VoiceEvent }[] {
    return triggers
      .filter(({ from }) => frame.triggers[from])
      .map(({ from, to, velocity, note }) => ({
        to,
        event: {
          velocity,
          value: frame.values[from],
          note: note ? quantize(frame.values[note.source]!, note.scale) : undefined
        }
      }))
  }

  function reset() {
    modulators.forEach((m) => m.impl.reset())
  }

  return { compute, triggered, reset, targetPaths, triggers }
}

export { createModulation }
