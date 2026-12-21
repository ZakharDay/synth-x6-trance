import * as Tone from 'tone'

import { createClock } from './clock.js'
import { createStructure } from './structure.js'
import { createHistory } from './history.js'
import { createParamRegistry, registerVoiceParams, mapNormalized } from './params.js'
import { createModulator } from '../types/modulators/index.js'
import { quantize, noteToMidi } from './music.js'
import { createMixer } from './mixer.js'
import { createVoice } from '../types/voices/index.js'
import { createSequencer } from './sequencer.js'
import { createConductor } from './conductor.js'
import { createParticipation } from './participation.js'
import { validatePatch, formatIssue } from '../schema/validate.ts'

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
  warnings.forEach((w) => console.warn(`[patch ${patch.meta?.id}] ${formatIssue(w)}`))

  if (errors.length) {
    throw new Error(
      `Патч ${patch.meta?.id ?? '?'} с ошибками:\n` + errors.map((e) => `— ${formatIssue(e)}`).join('\n')
    )
  }

  const seed = options.seed ?? patch.meta.seed ?? 1
  const controlRate = patch.engine?.controlRate ?? '64n'

  const clock = createClock({ bpm: patch.meta.bpm })
  const structure = createStructure(patch.structure)
  const params = createParamRegistry()
  const history = createHistory()

  // Звук: микшер, голоса, секвенсер
  const mixer = createMixer(patch.mix)
  const voices = {}

  Object.entries(patch.voices ?? {}).forEach(([id, spec]) => {
    const channel = mixer.createChannel(id, spec.channel)
    const voice = createVoice(id, spec, { channel, clock })
    registerVoiceParams(params, id, voice.params, spec.params)
    voices[id] = voice
  })

  // Параметры возвратов эффектов доступны модуляции по имени возврата:
  // delay.level, delay.feedback, reverb.roomSize…
  Object.entries(mixer.returnParams).forEach(([name, defs]) => registerVoiceParams(params, name, defs))

  // Sidechain: удар источника (бочки) приседает музыкальные шины
  const sidechainSource = voices[mixer.sidechainSource]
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

  const sequencer = createSequencer({
    clock,
    structure,
    voices,
    grooves: patch.grooves ?? {},
    phases: patch.structure.phases,
    // Какие слои звучат в каждой фазе — чтобы подписать редактируемые секвенции
    layers: Object.fromEntries(Object.entries(patch.conductor?.phases ?? {}).map(([id, phase]) => [id, phase.layers])),
    // Голоса, чьи секвенции можно править на стене
    editable: patch.layout?.sequencers ?? [],
    key: { root: patch.meta.root, scale: patch.meta.harmonyScale ?? 'minor' },
    // Значения модуляторов для выбора вариантов (гармония, узоры)
    getValues: (time) => history.at(time)?.values,
    conductor
  })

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

  // Триггеры: событие модулятора запускает голос.
  // { from: 'birdDice', to: 'birds', velocity?, note?: { source, low, high } }
  // Нота — значение source, квантованное в лад патча в диапазоне [low, high].
  const triggers = (patch.triggers ?? []).map((spec, i) => {
    const name = `триггер #${i} ${spec.from} → ${spec.to}`

    if (!modulatorById.has(spec.from)) throw new Error(`${name}: нет модулятора ${spec.from}`)
    if (!voices[spec.to]) throw new Error(`${name}: нет голоса ${spec.to}`)

    let note = null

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

    return { from: spec.from, to: spec.to, voice: voices[spec.to], velocity: spec.velocity ?? 1, note }
  })

  // Участие зрителя: параметры голосов, которых касается зритель,
  // должны применяться каждый тик, даже если на них нет связей
  const participation = createParticipation(patch.participation)

  participation.paths.forEach((path) => {
    const [owner, param] = path.split('.')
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

  const eventNotes = {}
  Object.entries(participation.events).forEach(([voiceId, event]) => {
    if (event.note) {
      eventNotes[voiceId] = {
        root: patch.meta.root,
        scale: patch.meta.scale,
        low: noteToMidi(event.note.low),
        high: noteToMidi(event.note.high)
      }
    }
  })

  const targetPaths = [...targetRoutes.keys()]
  const missingWarned = new Set()

  let tickId = null
  let running = false
  let modulationOn = true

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
      targets: {},
      triggers: {},
      participation: {}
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
        note: note ? quantize(values[note.source], note.scale) : undefined
      })
    })

    // 2–3. Внешние цели
    targetPaths.forEach((path) => {
      const param = params.get(path)
      let norm = param ? param.base : VIRTUAL_BASE

      // С выключенной модуляцией звучат авторские значения
      if (modulationOn) {
        targetRoutes.get(path).forEach((route) => {
          norm += contribution(route, values[route.from])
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
  function touch(path, amount) {
    if (!running) return
    participation.set(path, amount, clock.barsAt(clock.transport.now()))
  }

  function untouch(path) {
    participation.release(path, clock.barsAt(clock.transport.now()))
  }

  // Событие зрителя: голос в сетке, не чаще авторской паузы
  function fireEvent(voiceId) {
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
  function seek(bars) {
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
  function fire(voiceId, event = {}) {
    if (!running) return
    const time = clock.transport.nextSubdivision('16n')
    voices[voiceId].trigger(time, { velocity: 0.8, ...event })
  }

  // Сколько секунд назад голос звучал (для подсветки)
  function sinceHit(voiceId) {
    const now = clock.audibleTime()
    return now - voices[voiceId].hits.last(now)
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
    voices: Object.keys(voices).map((id) => ({ id, spec: patch.voices[id], lanes: voices[id].lanes ?? null, continuous: voices[id].continuous })),
    modulators: modulators.map(({ id, spec }) => ({ id, spec })),
    targetPaths,
    start,
    stop,
    isRunning: () => running,
    setModulation: (on) => (modulationOn = on),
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
    setConductor: (on) => conductor.setEnabled(on, clock.transport.now()),
    isConductorOn: conductor.isEnabled
  }
}

export { createEngine }
