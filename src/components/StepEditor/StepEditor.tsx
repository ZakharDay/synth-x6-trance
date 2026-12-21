import { Component, type Ref } from 'react'

import type { ArpSequence, DrumSequence } from '../../engine/sequencer.ts'
import StepGrid, { cellClass } from '../StepGrid/StepGrid.tsx'

// Правка шагов кликом. Бас: строки — сдвиг ноты от корня аккорда в
// полутонах, клик ставит ноту этой высоты, повторный убирает её. Ударные и
// арпеджио: строки — сила удара: X сильный, x обычный, o тихий

const VELOCITY_ROWS = [
  { label: 'X', velocity: 1 },
  { label: 'x', velocity: 0.75 },
  { label: 'o', velocity: 0.45 }
]

type Step = { velocity: number; note?: number }

type Props = {
  gridRef: Ref<StepGrid>
  sequence: DrumSequence | ArpSequence
  columns: number
  // Строки высоты сверху вниз; встреченные в секвенции добавятся сами
  pitchRows: number[]
  onStep(index: number, step: Step): void
}

export default class StepEditor extends Component<Props> {
  // Строки сетки: горит ли шаг и что сделает клик
  rows(): { label: string | number; isOn(i: number): boolean; next(i: number): Step }[] {
    const { sequence, pitchRows } = this.props
    const { velocities } = sequence.pattern

    if (sequence.kind === 'arp' || !sequence.pitched) {
      return VELOCITY_ROWS.map(({ label, velocity }) => ({
        label,
        isOn: (i) => velocities[i] === velocity,
        next: (i) => ({ velocity: velocities[i] === velocity ? 0 : velocity })
      }))
    }

    const { notes } = sequence.pattern
    const isOn = (i: number, pitch: number) => velocities[i]! > 0 && (notes[i] ?? 0) === pitch

    return [...new Set([...pitchRows, ...Object.values(notes)])]
      .sort((a, b) => b - a)
      .map((pitch) => ({
        label: pitch,
        isOn: (i) => isOn(i, pitch),
        next: (i) => (isOn(i, pitch) ? { velocity: 0 } : { velocity: velocities[i] || 0.75, note: pitch })
      }))
  }

  render() {
    const { gridRef, sequence, columns, onStep } = this.props
    const { length, velocities } = sequence.pattern
    const rows = this.rows()

    return (
      <StepGrid ref={gridRef} labels={rows.map((row) => row.label)} columns={columns} length={length}>
        {rows.flatMap((row, r) =>
          Array.from({ length }, (_, i) => {
            const on = row.isOn(i)
            return (
              <div
                key={`${r}:${i}`}
                className={cellClass(i, on && 'is-on', on && velocities[i]! >= 1 && 'is-accent')}
                style={{ gridRow: r + 1, gridColumn: i + 1 }}
                onClick={() => onStep(i, row.next(i))}
              />
            )
          })
        )}
      </StepGrid>
    )
  }
}
