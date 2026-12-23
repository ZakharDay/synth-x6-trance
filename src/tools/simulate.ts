import { createConductor, type FormState } from '../engine/conductor.ts'
import type { BarClock } from '../engine/clock.ts'
import { createModulation, type Frame } from '../engine/modulation.ts'
import { createParamRegistry, registerVoiceParams } from '../engine/params.ts'
import { createParticipation } from '../engine/participation.ts'
import { createSequencer, sequencerPatch, STEPS_PER_BAR } from '../engine/sequencer.ts'
import { createStructure } from '../engine/structure.ts'
import { returnParams } from '../types/effects/index.ts'
import { voiceTypes, type ParamDef, type Voice } from '../types/voices/index.ts'
import type { ParamSpec, VoiceEvent } from '../types/define.ts'
import type { PatchData } from '../schema/patch.ts'

// Прогон патча без звука: те же модуляция, секвенсор и дирижёр, что в движке,
// а вместо голосов — запись событий. Итог совпадает с тем, что сыграет система
// с тем же зерном случайности.

// Кадров модуляции на такт — как управляющая частота движка ('64n')
const TICKS_PER_BAR = 64
const TICKS_PER_STEP = TICKS_PER_BAR / STEPS_PER_BAR

// Кто сыграл событие: паттерн, модулятор (триггер) или сам дирижёр
export type HitSource = 'pattern' | 'trigger' | 'conductor'

export type Hit = {
  voice: string
  // Время в тактах от начала (0 — первый такт)
  bars: number
  phaseId: string
  source: HitSource
  event: VoiceEvent
}

export type Simulation = {
  hits: Hit[]
  // Кадр модуляции и решение дирижёра на начало каждого такта
  bars: { frame: Frame; form: FormState; chord: string; groove: string }[]
  // Что происходило с модулируемыми параметрами: крайние значения и доля
  // времени на краю диапазона (упёрся)
  targets: Record<string, { min: number; max: number; clipped: number }>
  // Сколько шагов играл каждый вариант: ключ — choiceKey(), внутри — номер
  // варианта (с нуля) или режим арпеджио
  choices: Record<string, Record<string, number>>
}

// Дорожка в груве и секции; у прогрессии вместо дорожки — 'harmony'
export const choiceKey = (groove: string, lane: string, phaseId: string) => `${groove}/${lane}/${phaseId}`

export function simulate(patch: PatchData, options: { seed?: number; bars?: number } = {}): Simulation {
  const seed = options.seed ?? patch.meta.seed ?? 1
  const length = options.bars ?? patch.structure.cycleBars
  const barSeconds = 240 / patch.meta.bpm

  const clock: BarClock = { barsAt: (time) => time / barSeconds, barsToSeconds: (bars) => bars * barSeconds }
  const structure = createStructure(patch.structure)
  const params = createParamRegistry()

  const hits: Hit[] = []
  let source: HitSource = 'pattern'
  let position = structure.at(0)

  const voices: Record<string, Voice> = {}
  const channels: Record<string, { volume: { cancelAndHoldAtTime(): void; setValueAtTime(): void; linearRampToValueAtTime(): void } }> = {}

  // Параметры без звука: те же диапазоны и значения, но применять их некуда
  const silent = (specs: Record<string, ParamSpec>): Record<string, ParamDef> =>
    Object.fromEntries(Object.entries(specs).map(([name, { min, max, curve, default: value }]) => [name, { min, max, curve, value, apply() {} }]))

  Object.entries(patch.voices).forEach(([id, spec]) => {
    const { params: specs, capabilities } = voiceTypes[spec.type]!
    voices[id] = {
      params: silent(specs),
      apply: {},
      hits: { add() {}, last: () => -Infinity },
      lanes: capabilities?.lanes,
      continuous: capabilities?.continuous ?? false,
      trigger: (time, event) => hits.push({ voice: id, bars: clock.barsAt(time), phaseId: position.phaseId, source, event })
    }
    channels[id] = { volume: { cancelAndHoldAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {} } }
    registerVoiceParams(params, id, voices[id].params, spec.params)
  })
  Object.entries(patch.mix.returns ?? {}).forEach(([name, spec]) => registerVoiceParams(params, name, silent(returnParams(spec))))

  const conductor = createConductor({ spec: patch.conductor, structure, voices, voiceSpecs: patch.voices, mixer: { channels }, clock })
  const modulation = createModulation({ patch, seed, params, participation: createParticipation() })

  let frame: Frame | null = null
  const sequencer = createSequencer({
    clock,
    structure,
    voices,
    ...sequencerPatch(patch),
    getValues: () => frame?.values,
    // Удары, которые дирижёр играет сам (дробь, подъём), отмечаем отдельно
    conductor: {
      ...conductor,
      step(...args) {
        source = 'conductor'
        conductor.step(...args)
        source = 'pattern'
      }
    }
  })

  const bars: Simulation['bars'] = []
  const targets: Simulation['targets'] = {}
  const choices: Simulation['choices'] = {}
  const ticks = length * TICKS_PER_BAR

  const countChoices = (time: number) => {
    const { groove, phaseId, lanes, arpModes, harmonyVariant } = sequencer.stateAt(time)!
    const count = (lane: string, choice: string | number) => {
      const seen = (choices[choiceKey(groove, lane, phaseId)] ??= {})
      seen[choice] = (seen[choice] ?? 0) + 1
    }
    count('harmony', harmonyVariant)
    Object.entries(lanes).forEach(([lane, { variant }]) => count(lane, variant))
    Object.entries(arpModes).forEach(([lane, mode]) => count(lane, mode))
  }

  // Порядок как у транспорта Tone: шаг секвенсора заводится раньше тика
  // модуляции, поэтому на общей границе идёт первым и видит прошлый кадр.
  // Только в самом начале, когда кадров ещё нет, первым идёт тик
  for (let tick = 0; tick < ticks; tick++) {
    const time = (tick / TICKS_PER_BAR) * barSeconds
    const isStep = tick % TICKS_PER_STEP === 0
    position = structure.at(tick / TICKS_PER_BAR)
    if (isStep && tick > 0) sequencer.step(time)

    frame = modulation.compute(time, tick / TICKS_PER_BAR, position)

    source = 'trigger'
    modulation.triggered(frame).forEach(({ to, event }) => {
      if (conductor.isActive(to)) voices[to]!.trigger(time, event)
    })
    source = 'pattern'

    Object.entries(frame.targets).forEach(([path, { norm, real }]) => {
      if (real === null) return
      const seen = (targets[path] ??= { min: real, max: real, clipped: 0 })
      seen.min = Math.min(seen.min, real)
      seen.max = Math.max(seen.max, real)
      if (norm === 0 || norm === 1) seen.clipped += 1 / ticks
    })

    if (tick === 0) sequencer.step(time)
    if (isStep) countChoices(time)
    if (tick % TICKS_PER_BAR === 0) {
      const step = sequencer.stateAt(time)!
      bars.push({ frame, form: conductor.stateAt(time)!, chord: step.chord, groove: step.groove })
    }
  }

  return { hits, bars, targets, choices }
}
