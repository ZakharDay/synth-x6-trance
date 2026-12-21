import { describePosition } from './clock.ts'
import type { StructureSpec } from '../schema/form.ts'

// Где мы в форме: цикл, фаза, фраза, такт:доля.
// Фазы задаются в патче в тактах цикла: { id, name, bars: [начало, конец] }.

function createStructure({ cycleBars, phraseBars, phases }: StructureSpec) {
  function at(bars: number) {
    const cycle = Math.floor(bars / cycleBars)
    const cycleBar = bars - cycle * cycleBars

    let phaseIndex = phases.findIndex(
      (phase) => cycleBar >= phase.bars[0] && cycleBar < phase.bars[1]
    )
    if (phaseIndex < 0) phaseIndex = phases.length - 1

    const phase = phases[phaseIndex]!
    const phaseLength = phase.bars[1] - phase.bars[0]

    return {
      cycle,
      cycleBar,
      cycleProgress: cycleBar / cycleBars,
      phaseIndex,
      phaseId: phase.id,
      phaseName: phase.name,
      phaseProgress: (cycleBar - phase.bars[0]) / phaseLength,
      phrase: Math.floor(bars / phraseBars),
      phraseProgress: (bars % phraseBars) / phraseBars,
      ...describePosition(bars)
    }
  }

  return { at, cycleBars, phraseBars, phases }
}

export type Structure = ReturnType<typeof createStructure>
// Где мы в форме в данный момент
export type Position = ReturnType<Structure['at']>

export { createStructure }
