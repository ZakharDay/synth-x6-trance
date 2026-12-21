import { createHistory } from './history.ts'
import type { BarClock } from './clock.ts'
import type { Position, Structure } from './structure.ts'
import type { ConductorSpec, GateRule, StructureSpec } from '../schema/form.ts'
import type { VoiceSpec } from '../schema/sound.ts'
import type { Voice } from '../types/voices/index.ts'

// Conductor — структурный мозг сущности. На каждой шестнадцатой решает:
//   • какие слои звучат в текущей фазе (phases.<id>.layers),
//   • какие слои дополнительно открыты энергией цикла (energy.gates),
//   • как плавно меняются уровни постоянных голосов и громкость слоёв
//     при смене фазы (phases.<id>.levels, fade),
//   • когда идут нарастания (builds) и сбивки в конце фраз (fills).
//
// patch.conductor: {
//   silence: -70,     — тишина постоянных голосов вне секции, дБ
//   energy: { source: 'breath', hysteresis: 0.03, gates: { 'hats.closed': { above: 0.3 } } },
//   phases: { shore: { layers: [...], levels: { ocean: 0 }, fade: 4 }, … },
//   roll:   { divisions: [{ from: 0, every: 4 }, …], doubleFrom: 0.875, velocity: [0.25, 0.95] },
//   builds: [{ bars: [8, 16], riser: 8 | { voice, bars, velocity },
//              roll: { voice: 'snare', bars: 4 }, mute: { beats: 2, layers: ['kick'] } }],
//   fills:  { every: 16, beats: 1, start: 0.6, voice: 'snare', mute: [...], skip: [...] }
// }
// Всё, кроме phases, необязательно: значения по умолчанию — CONDUCTOR_DEFAULTS.
// Голос шумового подъёма — riser.voice или единственный голос типа riser.
//
// Слой — голос ('acid') или дорожка голоса ('hats.closed').
// Слой 'hats' в списке включает все дорожки хэтов.
// Решения по энергии принимаются только в начале такта, чтобы не дребезжать.

const STEPS_PER_BAR = 16

type RollRules = {
  divisions: { from: number; every: number }[]
  doubleFrom: number
  velocity: [number, number]
}
type RiserRules = { voice: string | null; bars: number; velocity: number }
type BuildSpec = NonNullable<ConductorSpec['builds']>[number]
type Build = Omit<BuildSpec, 'riser'> & { riser?: RiserRules }
type Fills = NonNullable<ConductorSpec['fills']> & { start: number }

// Правила дирижёра, в которых всё необязательное уже заполнено
export type ConductorRules = Partial<Pick<ConductorSpec, 'energy' | 'phases'>> & {
  silence: number
  hysteresis: number
  roll: RollRules
  builds: Build[]
  fills: Fills | null
}

type RollStep = { step: number; velocity: number; doubled: boolean }

// Дробь или сбивка голоса, такты цикла [from, to)
export type RollEvent = {
  kind: 'build' | 'fill'
  from: number
  to: number
  length: number
  steps: RollStep[]
  mute: { layers: string[]; from: number } | null
  // Дробь в нарастании
  nextSection?: string | null
  buildFrom?: number
  total?: number
  // Сбивка в конце фразы
  big?: boolean
  section?: string
}

type BarRange = { from: number; to: number }
type MapRun = BarRange & { state: 'on' | 'gated'; level: number }
type MapEvent = BarRange & { kind: RollEvent['kind'] | 'riser'; big?: boolean; section?: string; nextSection?: string | null; bars?: number }

// Строка карты дирижёра: слой и что с ним происходит за цикл
export type MapRow = { key: string; voice: string; gate: GateRule | null; runs: MapRun[]; mutes: BarRange[]; events: MapEvent[] }

type Mode = 'build' | 'fill' | null

// Что решил дирижёр на шаге: какие голоса звучат, что заглушено
export type FormState = {
  time: number
  bars: number
  energy: number
  mode: Mode
  phaseId: string
  active: Set<string>
  mutes: Set<string>
}

// Громкость канала: дирижёр планирует её переходы
type LevelParam = {
  cancelAndHoldAtTime(time: number): unknown
  setValueAtTime(value: number, time: number): unknown
  linearRampToValueAtTime(value: number, time: number): unknown
}

type ConductorOptions = {
  spec?: ConductorSpec
  structure: Structure
  voices: Record<string, Voice>
  voiceSpecs: Record<string, VoiceSpec>
  mixer: { channels: Record<string, { volume: LevelParam }> }
  clock: BarClock
}

// Значения по умолчанию: так дирижёр звучал, пока они были в коде
const CONDUCTOR_DEFAULTS: { silence: number; hysteresis: number; roll: RollRules; fillStart: number; riserVelocity: number } = {
  // Громкость постоянных голосов вне их секции, дБ
  silence: -70,
  // Зазор порога энергии: открытый слой закрывается ниже порога − зазор,
  // закрытый открывается выше порога + зазор — чтобы не мигал на границе
  hysteresis: 0.03,
  // Форма дроби: ход 0…1 от начала к концу. every — шаг ударов в
  // шестнадцатых с этого места (4 — четверти, 2 — восьмые, 1 — шестнадцатые),
  // с doubleFrom — тридцать вторые, громкость растёт по velocity
  roll: {
    divisions: [
      { from: 0, every: 4 },
      { from: 0.5, every: 2 },
      { from: 0.75, every: 1 }
    ],
    doubleFrom: 0.875,
    velocity: [0.25, 0.95]
  },
  // Сбивка начинается уже плотной: с этого места хода дроби
  fillStart: 0.6,
  // Громкость шумового подъёма
  riserVelocity: 0.8
}

// Правила дирижёра со значениями по умолчанию и найденным голосом подъёма.
// voiceSpecs — voices патча (нужны типы голосов)
function normalizeConductor(spec: Partial<ConductorSpec> = {}, voiceSpecs: Record<string, VoiceSpec> = {}): ConductorRules {
  const riserVoice = Object.entries(voiceSpecs).find(([, voice]) => voice.type === 'riser')?.[0] ?? null
  const roll = { ...CONDUCTOR_DEFAULTS.roll, ...spec.roll }

  return {
    ...spec,
    silence: spec.silence ?? CONDUCTOR_DEFAULTS.silence,
    hysteresis: spec.energy?.hysteresis ?? CONDUCTOR_DEFAULTS.hysteresis,
    roll: { ...roll, divisions: [...roll.divisions].sort((a, b) => a.from - b.from) },
    builds: (spec.builds ?? []).map(({ riser: riserSpec, ...build }): Build => {
      if (riserSpec === undefined) return build
      const riser: Partial<RiserRules> & { bars: number } = typeof riserSpec === 'number' ? { bars: riserSpec } : riserSpec
      return {
        ...build,
        riser: { voice: riser.voice ?? riserVoice, bars: riser.bars, velocity: riser.velocity ?? CONDUCTOR_DEFAULTS.riserVelocity }
      }
    }),
    fills: spec.fills ? { ...spec.fills, start: spec.fills.start ?? CONDUCTOR_DEFAULTS.fillStart } : null
  }
}

// Форма дроби в точке хода progress 0…1: шаг ударов, громкость, тридцать вторые
function rollShape(progress: number, roll = CONDUCTOR_DEFAULTS.roll) {
  let division = roll.divisions[0]?.every ?? 1
  roll.divisions.forEach((d) => {
    if (progress >= d.from) division = d.every
  })
  const [low, high] = roll.velocity
  return {
    division,
    velocity: low + (high - low) * progress,
    doubled: progress >= roll.doubleFrom
  }
}

// Ход дроби внутри сбивки: от start до 1
function fillProgress(inFill: number, fillSteps: number, start = CONDUCTOR_DEFAULTS.fillStart) {
  return start + (1 - start) * (inFill / fillSteps)
}

// Где и как за цикл играет голос, которым управляет conductor (дробь в
// нарастаниях, сбивки в конце фраз) — для карты и развёртки на стене.
// Считает по тем же правилам, что и step(), поэтому картинка совпадает со звуком.
function describeRolls(spec: ConductorRules, structure: StructureSpec, voiceId: string): RollEvent[] {
  const events: RollEvent[] = []
  const { builds, fills } = spec
  const buildAt = (bar: number) => builds.find((build) => bar >= build.bars[0] && bar < build.bars[1])

  builds.forEach((build) => {
    if (build.roll?.voice !== voiceId) return
    const length = build.roll.bars * STEPS_PER_BAR
    const total = (build.bars[1] - build.bars[0]) * STEPS_PER_BAR
    const steps: RollStep[] = []

    for (let i = 0; i < length; i++) {
      const shape = rollShape(i / length, spec.roll)
      if (i % shape.division === 0) steps.push({ step: i, velocity: shape.velocity, doubled: shape.doubled })
    }

    // Глушение в конце нарастания: последние beats×4 шагов
    const muteSteps = build.mute ? Math.min(length, build.mute.beats * 4) : 0
    const nextPhase = structure.phases.find((phase) => phase.bars[0] === build.bars[1])

    events.push({
      kind: 'build',
      from: build.bars[1] - build.roll.bars,
      to: build.bars[1],
      length,
      steps,
      mute: build.mute ? { layers: build.mute.layers, from: length - muteSteps } : null,
      // Перед какой секцией дробь — подпись собирает стена
      nextSection: nextPhase?.name ?? null,
      buildFrom: build.bars[0],
      total
    })
  })

  if (fills?.voice === voiceId) {
    const phrases = Math.floor(structure.cycleBars / fills.every)
    const perBig = fills.bigEvery ? fills.bigEvery / fills.every : 0

    for (let phrase = 0; phrase < phrases; phrase++) {
      const big = perBig > 0 && phrase % perBig === perBig - 1
      const length = (big ? fills.bigBeats ?? fills.beats : fills.beats) * 4
      const to = (phrase + 1) * fills.every
      const from = to - length / STEPS_PER_BAR
      const phase = structure.phases.find((p) => from >= p.bars[0] && from < p.bars[1])

      // Внутри нарастания сбивки нет, в пропущенных фазах — тоже
      if (buildAt(from) || (phase && fills.skip?.includes(phase.id))) continue

      const steps = Array.from({ length }, (_, i) => {
        const shape = rollShape(fillProgress(i, length, fills.start), spec.roll)
        return { step: i, velocity: shape.velocity, doubled: shape.doubled }
      })

      events.push({
        kind: 'fill',
        big,
        from,
        to,
        length,
        steps,
        mute: fills.mute?.length ? { layers: fills.mute, from: 0 } : null,
        section: phase?.name ?? ''
      })
    }
  }

  return events.sort((a, b) => a.from - b.from)
}

// Порог энергии с гистерезисом: открыт ли слой после этого замера
function nextGate(open: boolean, energy: number, rule: GateRule, hysteresis = CONDUCTOR_DEFAULTS.hysteresis) {
  if ('above' in rule) return open ? energy > rule.above - hysteresis : energy > rule.above + hysteresis
  return open ? energy < rule.below + hysteresis : energy < rule.below - hysteresis
}

// Карта аранжировки на весь цикл — для стены. Считает по тем же правилам,
// что и step(): состав секций, сдвиги громкости, пороги энергии (замер в
// начале такта, с гистерезисом), нарастания, сбивки и глушение.
// energyAt(bar) — энергия в начале такта; layers — строки карты
// ([{ key: 'hats.closed', voice: 'hats' }, …]).
function describeArrangement(
  spec: ConductorRules,
  structure: StructureSpec,
  energyAt: (bar: number) => number,
  layers: { key: string; voice: string }[]
): { rows: MapRow[]; gates: Record<string, GateRule> } {
  const cycleBars = structure.cycleBars
  const phaseRules = spec.phases ?? {}
  const gates = spec.energy?.gates ?? {}
  const { builds, fills } = spec
  const phaseAt = (bar: number) => structure.phases.find((p) => bar >= p.bars[0] && bar < p.bars[1]) ?? structure.phases.at(-1)!

  // Пороги: прогоняем два цикла, чтобы состояние в начале цикла было как
  // при бесконечной игре, и берём второй
  const gateByBar: Record<string, boolean>[] = []
  const state: Record<string, boolean> = {}
  for (let bar = 0; bar < cycleBars * 2; bar++) {
    const energy = energyAt(bar % cycleBars)
    Object.entries(gates).forEach(([key, rule]) => {
      state[key] = nextGate(state[key] ?? false, energy, rule, spec.hysteresis)
    })
    if (bar >= cycleBars) gateByBar[bar - cycleBars] = { ...state }
  }

  // События дроби и сбивок (для голоса дробей) и шумового подъёма
  const rollVoices = new Set([...builds.map((b) => b.roll?.voice), fills?.voice].filter((voice) => voice !== undefined))
  const rolls: Record<string, RollEvent[]> = {}
  rollVoices.forEach((voice) => (rolls[voice] = describeRolls(spec, structure, voice)))

  const rows = layers.map(({ key, voice }): MapRow => {
    const runs: MapRun[] = []
    const gateKey = key in gates ? key : voice in gates ? voice : null

    for (let bar = 0; bar < cycleBars; bar++) {
      const phase = phaseAt(bar)
      const rules = phaseRules[phase.id]
      let cell: Pick<MapRun, 'state' | 'level'> | null = null
      if (inLayers(rules?.layers ?? [], key, voice)) {
        const level = rules?.levels?.[voice] ?? 0
        const open = !gateKey || gateByBar[bar]![gateKey]
        cell = { state: open ? 'on' : 'gated', level }
      }
      const last = runs.at(-1)
      if (cell && last && last.to === bar && last.state === cell.state && last.level === cell.level) last.to = bar + 1
      else if (cell) runs.push({ from: bar, to: bar + 1, ...cell })
    }

    // Глушение: конец нарастаний и сбивки
    const mutes: BarRange[] = []
    builds.forEach((build) => {
      if (build.mute && inLayers(build.mute.layers, key, voice)) {
        mutes.push({ from: build.bars[1] - build.mute.beats / 4, to: build.bars[1] })
      }
    })
    if (fills?.mute && inLayers(fills.mute, key, voice)) {
      rolls[fills.voice]?.filter((e) => e.kind === 'fill').forEach((e) => mutes.push({ from: e.from, to: e.to }))
    }

    // События, которые дирижёр играет сам
    const events: MapEvent[] = []
    rolls[voice]?.forEach((e) => events.push({ from: e.from, to: e.to, kind: e.kind, big: e.big, section: e.section, nextSection: e.nextSection }))
    builds.forEach((build) => {
      if (build.riser && voice === build.riser.voice) {
        events.push({ from: build.bars[0], to: build.bars[0] + build.riser.bars, kind: 'riser', bars: build.riser.bars })
      }
    })

    return { key, voice, gate: gateKey ? gates[gateKey]! : null, runs, mutes, events }
  })

  return { rows, gates }
}

// Входит ли слой в список: по себе ('hats.closed') или по голосу ('hats')
function inLayers(list: string[], key: string, voice: string): boolean {
  return list.includes(key) || list.includes(voice)
}

function createConductor({ spec: rawSpec, structure, voices, voiceSpecs, mixer, clock }: ConductorOptions) {
  const spec = normalizeConductor(rawSpec, voiceSpecs)
  const history = createHistory<FormState>(256)
  const phaseRules = spec.phases ?? {}
  const gates = spec.energy?.gates ?? {}
  const energySource = spec.energy?.source ?? null
  const { builds, fills } = spec

  structure.phases.forEach((phase) => {
    if (!phaseRules[phase.id]) {
      console.warn(`[conductor] для фазы ${phase.id} нет правил: звучит всё`)
    }
  })

  let enabled = true
  let lastPhaseId: string | null = null
  const gateState: Record<string, boolean> = {}
  let mutedLayers = new Set<string>()

  // Открыт ли слой порогом энергии (с гистерезисом)
  function updateGates(energy: number) {
    Object.entries(gates).forEach(([key, rule]) => {
      gateState[key] = nextGate(gateState[key] ?? false, energy, rule, spec.hysteresis)
    })
  }

  function isActive(key: string, voiceId = key.split('.')[0]!): boolean {
    if (!enabled) return true

    const rules = lastPhaseId === null ? undefined : phaseRules[lastPhaseId]
    if (!rules) return true

    if (!inLayers(rules.layers, key, voiceId)) return false
    if (mutedLayers.has(key) || mutedLayers.has(voiceId)) return false

    const gateKey = key in gates ? key : voiceId in gates ? voiceId : null
    if (gateKey && !gateState[gateKey]) return false

    return true
  }

  // Уровни голосов при смене фазы: постоянные голоса (океан, цикады)
  // уходят в тишину, если их нет в слоях; levels — сдвиг в дБ
  function applyLevels(time: number, phaseId: string, fadeBars: number, fromSilence = false) {
    const rules = phaseRules[phaseId]
    const fade = clock.barsToSeconds(fadeBars)

    Object.entries(voices).forEach(([id, voice]) => {
      const base = voiceSpecs[id]!.channel.volume ?? 0
      const offset = rules?.levels?.[id] ?? 0
      const audible = !voice.continuous || !enabled || inLayers(rules?.layers ?? [], id, id)
      const target = enabled ? (audible ? base + offset : spec.silence) : base
      const volume = mixer.channels[id]!.volume

      volume.cancelAndHoldAtTime(time)
      // При первом запуске постоянные голоса проявляются из тишины
      if (fromSilence && voice.continuous && enabled) volume.setValueAtTime(spec.silence, time)
      volume.linearRampToValueAtTime(target, time + Math.max(fade, 0.01))
    })
  }

  function buildAt(cycleBar: number): Build | null {
    return builds.find((build) => cycleBar >= build.bars[0] && cycleBar < build.bars[1]) ?? null
  }

  // Дробь: чем ближе конец, тем чаще удары и громче
  function playRoll(time: number, voiceId: string, progress: number, stepSeconds: number, index: number) {
    const voice = voices[voiceId]
    const { division, velocity, doubled } = rollShape(progress, spec.roll)
    if (!voice || index % division !== 0) return

    voice.trigger(time, { velocity })

    // Последняя восьмая часть — тридцать вторые
    if (doubled) voice.trigger(time + stepSeconds / 2, { velocity })
  }

  function step(time: number, index: number, position: Position, values: Record<string, number>) {
    const bars = index / STEPS_PER_BAR
    const stepInBar = index % STEPS_PER_BAR
    const cycleBar = position.cycleBar
    const stepSeconds = clock.barsToSeconds(1 / STEPS_PER_BAR)
    const energy = energySource ? values[energySource] ?? 0 : 1

    if (stepInBar === 0 || lastPhaseId === null) updateGates(energy)

    // Смена фазы
    if (position.phaseId !== lastPhaseId) {
      const first = lastPhaseId === null
      lastPhaseId = position.phaseId
      const rules = phaseRules[lastPhaseId]
      const fade = rules?.fade ?? 2
      applyLevels(time, lastPhaseId, first ? rules?.introFade ?? fade : fade, first)
    }

    const mutes = new Set<string>()
    let mode: Mode = null

    // Нарастание
    const build = enabled ? buildAt(cycleBar) : null

    if (build) {
      mode = 'build'
      const [from, to] = build.bars
      const local = (cycleBar - from) * STEPS_PER_BAR
      const total = (to - from) * STEPS_PER_BAR

      const riserVoice = build.riser?.voice ? voices[build.riser.voice] : undefined
      if (Math.round(local) === 0 && build.riser && riserVoice) {
        riserVoice.trigger(time, { velocity: build.riser.velocity, bars: build.riser.bars })
      }

      if (build.roll) {
        const rollSteps = build.roll.bars * STEPS_PER_BAR
        const rollStart = total - rollSteps
        const inRoll = local - rollStart

        if (inRoll >= 0) {
          playRoll(time, build.roll.voice, inRoll / rollSteps, stepSeconds, Math.round(inRoll))
        }
      }

      if (build.mute && total - local <= build.mute.beats * 4) {
        build.mute.layers.forEach((layer) => mutes.add(layer))
      }
    }

    // Сбивка в конце фразы
    if (enabled && !build && fills && !fills.skip?.includes(position.phaseId)) {
      const phraseSteps = fills.every * STEPS_PER_BAR
      const phraseStep = index % phraseSteps
      // Каждая bigEvery/every-я фраза заканчивается длинной сбивкой
      const phrasesPerBig = fills.bigEvery ? fills.bigEvery / fills.every : 0
      const big = phrasesPerBig > 0 && Math.floor(index / phraseSteps) % phrasesPerBig === phrasesPerBig - 1
      const fillSteps = (big ? fills.bigBeats ?? fills.beats : fills.beats) * 4
      const inFill = phraseStep - (phraseSteps - fillSteps)

      if (inFill >= 0) {
        mode = 'fill'
        ;(fills.mute ?? []).forEach((layer) => mutes.add(layer))
        playRoll(time, fills.voice, fillProgress(inFill, fillSteps, fills.start), stepSeconds, 0)
      }
    }

    mutedLayers = mutes

    const active = Object.entries(voices)
      .filter(([id, { lanes }]) => {
        return lanes ? lanes.some((lane) => isActive(`${id}.${lane}`, id)) : isActive(id, id)
      })
      .map(([id]) => id)

    // Голоса, которые запускает сам conductor (нарастание, дробь)
    if (build?.riser?.voice) active.push(build.riser.voice)
    if (build?.roll) active.push(build.roll.voice)
    if (mode === 'fill' && fills) active.push(fills.voice)

    history.push({ time, bars, energy, mode, phaseId: lastPhaseId, active: new Set(active), mutes: new Set(mutes) })
  }

  function reset() {
    lastPhaseId = null
    Object.keys(gateState).forEach((key) => delete gateState[key])
    mutedLayers = new Set()
    history.clear()
  }

  function setEnabled(on: boolean, time: number) {
    enabled = on
    // Переприменяем уровни: без conductor все голоса на авторской громкости
    if (lastPhaseId) applyLevels(time, lastPhaseId, 1)
  }

  return {
    step,
    isActive,
    reset,
    setEnabled,
    isEnabled: () => enabled,
    stateAt: history.at
  }
}

export type Conductor = ReturnType<typeof createConductor>

export { createConductor, normalizeConductor, describeRolls, describeArrangement, rollShape, CONDUCTOR_DEFAULTS }
