import * as Tone from 'tone'

import { createClock } from './clock.ts'
import { createStructure } from './structure.ts'
import { createHistory } from './history.ts'
import { createParamRegistry, registerVoiceParams, mapNormalized } from './params.ts'
import { createModulator } from '../types/modulators/index.ts'
import { quantize, noteToMidi } from './music.ts'
import { createMixer } from './mixer.ts'
import { createVoice } from '../types/voices/index.ts'
import { createSequencer } from './sequencer.ts'
import { createConductor } from './conductor.ts'
import { createParticipation } from './participation.ts'
import { validatePatch, formatIssue } from '../schema/validate.ts'
import type { Key, NoteRange } from './music.ts'
import type { Position } from './structure.ts'
import type { VoiceEvent } from '../types/define.ts'
import type { Modulator } from '../types/modulators/index.ts'
import type { Voice } from '../types/voices/index.ts'
import type { ModulatorSpec, RouteSpec } from '../schema/modulators.ts'
import type { PatchInput } from '../schema/patch.ts'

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
  extras: Record<string, { bits?: number[]; pulses?: number; hz?: number }>
  modParams: Record<string, Values>
  targets: Record<string, TargetValue>
  participation: Values
}

// Триггер, готовый к запуску
type Trigger = { from: string; to: string; voice: Voice; velocity: number; note: { source: string; scale: NoteRange } | null }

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

// input — патч любого известного формата; дальше движок и стена работают
// с проверенным патчем в текущем формате (engine.patch)
function createEngine(input: PatchInput, options: { seed?: number } = {}) {
  const { errors, warnings, patch, migratedFrom } = validatePatch(input)
  const id = input.meta?.id ?? '?'
  if (migratedFrom) console.info(`[patch ${id}] переведён из формата ${migratedFrom}`)
  warnings.forEach((w) => console.warn(`[patch ${id}] ${formatIssue(w)}`))

  if (!patch || errors.length) {
    throw new Error(
      `Патч ${id} с ошибками:\n` + errors.map((e) => `— ${formatIssue(e)}`).join('\n')
    )
  }

  const seed = options.seed ?? patch.meta.seed ?? 1
  const controlRate = patch.engine?.controlRate ?? '64n'

  const clock = createClock({ bpm: patch.meta.bpm })
  const structure = createStructure(patch.structure)
  const params = createParamRegistry()
  const history = createHistory<Frame>()

  // Звук: микшер, голоса, секвенсер
  const mixer = createMixer(patch.mix)
  const voices: Record<string, Voice> = {}

  Object.entries(patch.voices).forEach(([id, spec]) => {
    const channel = mixer.createChannel(id, spec.channel)
    const voice = createVoice(id, spec, { channel, clock })
    registerVoiceParams(params, id, voice.params, spec.params)
    voices[id] = voice
  })

  // Параметры возвратов эффектов доступны модуляции по имени возврата:
  // delay.level, delay.feedback, reverb.roomSize…
  Object.entries(mixer.returnParams).forEach(([name, defs]) => registerVoiceParams(params, name, defs))

  // Sidechain: удар источника (бочки) приседает музыкальные шины
  const sidechainSource = mixer.sidechainSource ? voices[mixer.sidechainSource] : undefined
  if (sidechainSource) {
    const trigger = sidechainSource.trigger
    sidechainSource.trigger = (time, event) => {
      trigger(time, event)
      mixer.duck(time)
    }
  }

  const conductor = createConductor({
    spec: patch.conductor,
    structure,
    voices,
    voiceSpecs: patch.voices,
    mixer,
    clock
  })

  const { root, scale } = patch.meta
  const key: Key = { root, scale: patch.meta.harmonyScale ?? 'minor' }

  const sequencer = createSequencer({
    clock,
    structure,
    voices,
    grooves: patch.grooves,
    phases: patch.structure.phases,
    // Какие слои звучат в каждой фазе — чтобы подписать редактируемые секвенции
    layers: Object.fromEntries(Object.entries(patch.conductor?.phases ?? {}).map(([id, phase]) => [id, phase.layers])),
    // Голоса, чьи секвенции можно править на стене
    editable: patch.layout?.sequencers ?? [],
    key,
    // Значения модуляторов для выбора вариантов (гармония, узоры)
    getValues: (time) => history.at(time)?.values,
    conductor
  })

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
    const voice = voices[spec.to]
    if (!voice) throw new Error(`${name}: нет голоса ${spec.to}`)

    let note: Trigger['note'] = null

    if (spec.note) {
      if (!modulatorById.has(spec.note.source)) {
        throw new Error(`${name}: нет модулятора ${spec.note.source} для ноты`)
      }

      note = {
        source: spec.note.source,
        scale: {
          root,
          scale,
          low: noteToMidi(spec.note.low),
          high: noteToMidi(spec.note.high)
        }
      }
    }

    return { from: spec.from, to: spec.to, voice, velocity: spec.velocity ?? 1, note }
  })

  // Участие зрителя: параметры голосов, которых касается зритель,
  // должны применяться каждый тик, даже если на них нет связей
  const participation = createParticipation(patch.participation)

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

  Object.keys(participation.events).forEach((voiceId) => {
    if (!voices[voiceId]) console.warn(`[participation] нет голоса ${voiceId} для события`)
  })

  const eventNotes: Record<string, NoteRange> = {}
  Object.entries(participation.events).forEach(([voiceId, event]) => {
    if (event.note) {
      eventNotes[voiceId] = {
        root,
        scale,
        low: noteToMidi(event.note.low),
        high: noteToMidi(event.note.high)
      }
    }
  })

  const targetPaths = [...targetRoutes.keys()]
  const missingWarned = new Set<string>()

  let tickId: number | null = null
  let running = false
  let modulationOn = true

  function tick(time: number) {
    // Тик, запланированный до остановки, не должен оживить историю
    if (!running) return

    const bars = clock.barsAt(time)
    const values: Values = {}
    const frame: Frame = {
      time,
      bars,
      structure: structure.at(bars),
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

    // Триггеры голосов
    triggers.forEach(({ from, to, voice, velocity, note }) => {
      if (!frame.triggers[from]) return
      if (!conductor.isActive(to)) return

      voice.trigger(time, {
        velocity,
        value: values[from],
        note: note ? quantize(values[note.source]!, note.scale) : undefined
      })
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
      clock.repeat((time) => {
        if (running) sequencer.step(time)
      }, '16n')
    }

    running = true
    clock.start()
  }

  function stop() {
    if (!running) return

    running = false
    clock.stop()
    history.clear()
    sequencer.reset()
    conductor.reset()
    participation.reset()
    modulators.forEach((m) => m.impl.reset())
  }

  // Кадр, который слышно сейчас
  function currentFrame() {
    if (!running) return null
    return history.at(clock.audibleTime())
  }

  // Состояние секвенсера (грув, аккорд) в слышимый момент
  function currentStep() {
    if (!running) return null
    return sequencer.stateAt(clock.audibleTime())
  }

  // Зритель касается параметра: amount −1…1 внутри авторского диапазона
  function touch(path: string, amount: number) {
    if (!running) return
    participation.set(path, amount, clock.barsAt(clock.transport.now()))
  }

  function untouch(path: string) {
    participation.release(path, clock.barsAt(clock.transport.now()))
  }

  // Событие зрителя: голос в сетке, не чаще авторской паузы
  function fireEvent(voiceId: string): boolean {
    if (!running) return false
    if (!conductor.isActive(voiceId) && !participation.events[voiceId]?.always) return false
    if (!participation.claimEvent(voiceId, clock.barsAt(clock.transport.now()))) return false

    const scale = eventNotes[voiceId]
    fire(voiceId, {
      value: Math.random(),
      note: scale ? quantize(Math.random(), scale) : undefined
    })
    return true
  }

  // Перейти на такт (отладка)
  function seek(bars: number) {
    if (!running) return
    clock.seek(bars)
  }

  // Состояние conductor в слышимый момент
  function currentForm() {
    if (!running) return null
    return conductor.stateAt(clock.audibleTime())
  }

  // Запустить голос вручную (отладка, позже — участие зрителя),
  // с квантованием к ближайшей шестнадцатой
  function fire(voiceId: string, event: VoiceEvent = {}) {
    if (!running) return
    const time = clock.transport.nextSubdivision('16n')
    voices[voiceId]?.trigger(time, { velocity: 0.8, ...event })
  }

  // Сколько секунд назад голос звучал (для подсветки)
  function sinceHit(voiceId: string): number {
    const now = clock.audibleTime()
    return now - (voices[voiceId]?.hits.last(now) ?? -Infinity)
  }

  return {
    patch,
    seed,
    clock,
    structure,
    params,
    mixer,
    sequencer,
    // Голоса для интерфейса: спецификация и свойства из описания типа
    voices: Object.entries(voices).map(([id, { lanes, continuous }]) => ({ id, spec: patch.voices[id]!, lanes: lanes ?? null, continuous })),
    modulators: modulators.map(({ id, spec }) => ({ id, spec })),
    targetPaths,
    start,
    stop,
    isRunning: () => running,
    setModulation: (on: boolean) => (modulationOn = on),
    isModulationOn: () => modulationOn,
    frameAt: history.at,
    currentFrame,
    currentStep,
    sinceHit,
    fire,
    seek,
    currentForm,
    touch,
    untouch,
    fireEvent,
    participation,
    // note — откуда триггер берёт высоту ноты (модулятор и лад) — для стены
    triggerSpecs: triggers.map(({ from, to, note }) => ({ from, to, note })),
    setConductor: (on: boolean) => conductor.setEnabled(on, clock.transport.now()),
    isConductorOn: conductor.isEnabled
  }
}

export type Engine = ReturnType<typeof createEngine>

export { createEngine }
