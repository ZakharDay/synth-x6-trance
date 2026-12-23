import * as Tone from 'tone'

import { createClock } from './clock.ts'
import { createStructure } from './structure.ts'
import { createHistory } from './history.ts'
import { createModulation, type Frame } from './modulation.ts'
import { createParamRegistry, registerVoiceParams } from './params.ts'
import { quantize, noteToMidi } from './music.ts'
import { createMixer } from './mixer.ts'
import { createVoice } from '../types/voices/index.ts'
import { createSequencer, sequencerPatch } from './sequencer.ts'
import { createConductor } from './conductor.ts'
import { createParticipation } from './participation.ts'
import { createTape } from './tape.ts'
import { validatePatch, formatIssue } from '../schema/validate.ts'
import type { NoteRange } from './music.ts'
import type { VoiceEvent } from '../types/define.ts'
import type { Voice } from '../types/voices/index.ts'
import type { PatchInput } from '../schema/patch.ts'

// Движок: собирает систему из патча и ведёт её по времени.
//
// На каждом тике управляющей частоты (по умолчанию 64-я нота, ~39 раз в секунду
// при 145 BPM), опережая звук на lookAhead планировщика, он берёт кадр
// модуляции (modulation.ts), запускает триггеры, планирует изменения
// параметров на точное время тика и кладёт кадр в историю, откуда его берёт
// интерфейс в слышимый момент. Так у звука, картинки и логики один источник правды.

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

  const sequencer = createSequencer({
    clock,
    structure,
    voices,
    ...sequencerPatch(patch),
    // Значения модуляторов для выбора вариантов (гармония, узоры)
    getValues: (time) => history.at(time)?.values,
    conductor
  })

  // Участие зрителя: параметры голосов, которых касается зритель,
  // должны применяться каждый тик, даже если на них нет связей
  const participation = createParticipation(patch.participation)

  Object.keys(participation.events).forEach((voiceId) => {
    if (!voices[voiceId]) console.warn(`[participation] нет голоса ${voiceId} для события`)
  })

  const { root, scale } = patch.meta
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

  // Модуляция: модуляторы, связи и триггеры (расчёт без звука)
  const modulation = createModulation({ patch, seed, params, participation })

  // Лента: что на самом деле сыграно за круг — для карты дирижёра
  const tape = createTape({ cycleBars: structure.cycleBars, paths: modulation.targetPaths, barsAt: clock.barsAt })
  Object.entries(voices).forEach(([id, voice]) => {
    const trigger = voice.trigger
    voice.trigger = (time, event) => {
      trigger(time, event)
      tape.writeNote(id, time, event)
    }
  })

  let tickId: number | null = null
  let running = false
  let modulationOn = true

  function tick(time: number) {
    // Тик, запланированный до остановки, не должен оживить историю
    if (!running) return

    const bars = clock.barsAt(time)
    const frame = modulation.compute(time, bars, structure.at(bars), modulationOn)

    // Триггеры голосов — если дирижёр их сейчас пускает
    modulation.triggered(frame).forEach(({ to, event }) => {
      if (conductor.isActive(to)) voices[to]?.trigger(time, event)
    })

    // Изменения параметров — на точное время тика
    Object.entries(frame.targets).forEach(([path, { real }]) => {
      if (real !== null) params.get(path)?.apply(real, time)
    })

    // История для интерфейса
    history.push(frame)
    tape.writeFrame(frame)
  }

  async function start() {
    if (running) return

    // iPhone глушит Web Audio в беззвучном режиме, пока страница не
    // объявит себя проигрывателем (Safari 16.4+, в других браузерах поля нет)
    const { audioSession } = navigator as { audioSession?: { type: string } }
    if (audioSession) audioSession.type = 'playback'

    await Tone.start()

    if (tickId === null) {
      tickId = clock.repeat(tick, controlRate)
      clock.repeat((time) => {
        if (running) sequencer.step(time)
      }, '16n')
    }

    running = true
    mixer.setOutput(true)
    clock.start()
  }

  function stop() {
    if (!running) return

    running = false
    mixer.setOutput(false)
    clock.stop()
    history.clear()
    tape.reset()
    sequencer.reset()
    conductor.reset()
    participation.reset()
    modulation.reset()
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
    modulators: patch.modulators.map((spec) => ({ id: spec.id, spec })),
    targetPaths: modulation.targetPaths,
    start,
    stop,
    isRunning: () => running,
    setModulation: (on: boolean) => (modulationOn = on),
    isModulationOn: () => modulationOn,
    frameAt: history.at,
    tape,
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
    triggerSpecs: modulation.triggers.map(({ from, to, note }) => ({ from, to, note })),
    setConductor: (on: boolean) => conductor.setEnabled(on, clock.transport.now()),
    isConductorOn: conductor.isEnabled
  }
}

export type Engine = ReturnType<typeof createEngine>

export { createEngine }
