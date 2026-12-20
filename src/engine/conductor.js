import { createHistory } from './history.js'

// Conductor — структурный мозг сущности. На каждой шестнадцатой решает:
//   • какие слои звучат в текущей фазе (phases.<id>.layers),
//   • какие слои дополнительно открыты энергией цикла (energy.gates),
//   • как плавно меняются уровни постоянных голосов и громкость слоёв
//     при смене фазы (phases.<id>.levels, fade),
//   • когда идут нарастания (builds) и сбивки в конце фраз (fills).
//
// patch.conductor: {
//   energy: { source: 'breath', gates: { 'hats.closed': { above: 0.3 } } },
//   phases: { shore: { layers: [...], levels: { ocean: 0 }, fade: 4 }, … },
//   builds: [{ bars: [8, 16], riser: 8, roll: { voice: 'snare', bars: 4 },
//              mute: { beats: 2, layers: ['kick'] } }],
//   fills:  { every: 16, beats: 1, voice: 'snare', mute: [...], skip: [...] }
// }
//
// Слой — голос ('acid') или дорожка голоса ('hats.closed').
// Слой 'hats' в списке включает все дорожки хэтов.
// Решения по энергии принимаются только в начале такта, чтобы не дребезжать.

const STEPS_PER_BAR = 16
const SILENT_DB = -70
const HYSTERESIS = 0.03

function createConductor({ spec = {}, structure, voices, voiceSpecs, mixer, clock }) {
  const history = createHistory(256)
  const phaseRules = spec.phases ?? {}
  const gates = spec.energy?.gates ?? {}
  const energySource = spec.energy?.source ?? null
  const builds = spec.builds ?? []
  const fills = spec.fills ?? null

  structure.phases.forEach((phase) => {
    if (!phaseRules[phase.id]) {
      console.warn(`[conductor] для фазы ${phase.id} нет правил: звучит всё`)
    }
  })

  let enabled = true
  let lastPhaseId = null
  const gateState = {}
  let current = { mutes: new Set(), mode: null }

  function inLayers(list, key, voiceId) {
    return list.includes(key) || list.includes(voiceId)
  }

  // Открыт ли слой порогом энергии (с гистерезисом)
  function updateGates(energy) {
    Object.entries(gates).forEach(([key, rule]) => {
      const open = gateState[key] ?? false

      if (rule.above !== undefined) {
        gateState[key] = open ? energy > rule.above - HYSTERESIS : energy > rule.above + HYSTERESIS
      } else if (rule.below !== undefined) {
        gateState[key] = open ? energy < rule.below + HYSTERESIS : energy < rule.below - HYSTERESIS
      }
    })
  }

  function isActive(key, voiceId = key.split('.')[0]) {
    if (!enabled) return true

    const rules = phaseRules[lastPhaseId]
    if (!rules) return true

    if (!inLayers(rules.layers ?? [], key, voiceId)) return false
    if (current.mutes.has(key) || current.mutes.has(voiceId)) return false

    const gateKey = key in gates ? key : voiceId in gates ? voiceId : null
    if (gateKey && !gateState[gateKey]) return false

    return true
  }

  // Уровни голосов при смене фазы: постоянные голоса (океан, цикады)
  // уходят в тишину, если их нет в слоях; levels — сдвиг в дБ
  function applyLevels(time, phaseId, fadeBars, fromSilence = false) {
    const rules = phaseRules[phaseId] ?? {}
    const fade = clock.barsToSeconds(fadeBars)

    Object.entries(voices).forEach(([id, voice]) => {
      const base = voiceSpecs[id].channel?.volume ?? 0
      const offset = rules.levels?.[id] ?? 0
      const audible = !voice.continuous || !enabled || inLayers(rules.layers ?? [], id, id)
      const target = enabled ? (audible ? base + offset : SILENT_DB) : base
      const volume = mixer.channels[id].volume

      volume.cancelAndHoldAtTime(time)
      // При первом запуске постоянные голоса проявляются из тишины
      if (fromSilence && voice.continuous && enabled) volume.setValueAtTime(SILENT_DB, time)
      volume.linearRampToValueAtTime(target, time + Math.max(fade, 0.01))
    })
  }

  function buildAt(cycleBar) {
    return builds.find((build) => cycleBar >= build.bars[0] && cycleBar < build.bars[1]) ?? null
  }

  // Дробь: чем ближе конец, тем чаще удары и громче
  function playRoll(time, voiceId, progress, stepSeconds) {
    const division = progress < 0.5 ? 4 : progress < 0.75 ? 2 : 1
    const velocity = 0.25 + 0.7 * progress
    return { division, velocity, voice: voices[voiceId], time, stepSeconds, progress }
  }

  function triggerRoll(roll, index) {
    if (!roll.voice) return
    if (index % roll.division !== 0) return

    roll.voice.trigger(roll.time, { velocity: roll.velocity })

    // Последняя восьмая часть — тридцать вторые
    if (roll.progress >= 0.875) {
      roll.voice.trigger(roll.time + roll.stepSeconds / 2, { velocity: roll.velocity })
    }
  }

  function step(time, index, position, values) {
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
      const rules = phaseRules[lastPhaseId] ?? {}
      applyLevels(time, lastPhaseId, first ? rules.introFade ?? rules.fade ?? 2 : rules.fade ?? 2, first)
    }

    const mutes = new Set()
    let mode = null

    // Нарастание
    const build = enabled ? buildAt(cycleBar) : null

    if (build) {
      mode = 'build'
      const [from, to] = build.bars
      const local = (cycleBar - from) * STEPS_PER_BAR
      const total = (to - from) * STEPS_PER_BAR

      if (Math.round(local) === 0 && build.riser && voices.riser) {
        voices.riser.trigger(time, { velocity: 0.8, bars: build.riser })
      }

      if (build.roll) {
        const rollSteps = build.roll.bars * STEPS_PER_BAR
        const rollStart = total - rollSteps
        const inRoll = local - rollStart

        if (inRoll >= 0) {
          triggerRoll(playRoll(time, build.roll.voice, inRoll / rollSteps, stepSeconds), Math.round(inRoll))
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
        triggerRoll(playRoll(time, fills.voice, 0.6 + 0.4 * (inFill / fillSteps), stepSeconds), 0)
      }
    }

    current = { mutes, mode }

    const active = Object.keys(voices).filter((id) => {
      const lanes = voices[id].lanes
      return lanes ? lanes.some((lane) => isActive(`${id}.${lane}`, id)) : isActive(id, id)
    })

    // Голоса, которые запускает сам conductor (нарастание, дробь)
    if (build?.riser) active.push('riser')
    if (build?.roll) active.push(build.roll.voice)
    if (mode === 'fill') active.push(fills.voice)

    history.push({ time, bars, energy, mode, phaseId: lastPhaseId, active: new Set(active) })
  }

  function reset() {
    lastPhaseId = null
    Object.keys(gateState).forEach((key) => delete gateState[key])
    current = { mutes: new Set(), mode: null }
    history.clear()
  }

  function setEnabled(on, time) {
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

export { createConductor }
