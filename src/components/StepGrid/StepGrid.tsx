import { Component, createRef, type ReactNode } from 'react'

import { t } from '../../ui/labels.ts'
import { classes } from '../../ui/moment.ts'

// Сетка шагов: подписи строк, клетки, курсор играющего шага. Клетки кладёт
// тот, кто её подключает (StepEditor, PianoRoll, RollPanel)

type Props = {
  labels: (string | number)[]
  // Сколько шагов помещается по ширине
  columns: number
  // Сколько шагов занято: справа от них — место с подписью «конец»
  length?: number
  // Широкие подписи: имена нот, слова
  wide?: boolean
  children: ReactNode
}

// Клетка: отметки долей и тактов плюс свои состояния
export function cellClass(step: number, ...states: (string | false | undefined)[]): string {
  return classes('cell', step % 4 === 0 && 'is-beat', step % 16 === 0 && step > 0 && 'is-bar', ...states)
}

// Длина в шестнадцатых словами: «4 bar» или «12/16»
export function sizeText(length: number): string {
  const bars = length / 16
  return bars >= 1 ? t('wall.bars', { bars }) : `${length}/16`
}

export default class StepGrid extends Component<Props> {
  playhead = createRef<HTMLDivElement>()

  // Играющий шаг; null — эта секвенция сейчас не звучит
  setPlayhead(position: number | null) {
    const head = this.playhead.current
    if (!head) return
    head.style.opacity = position === null ? '0' : '1'
    if (position !== null) head.style.left = `${(position / this.props.columns) * 100}%`
  }

  render() {
    const { labels, columns, length = columns, wide, children } = this.props

    return (
      <div className="StepGrid">
        <div className={classes('labels', wide && 'wide')}>
          {labels.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
        <div
          className="grid"
          style={{ gridTemplateColumns: `repeat(${columns}, 1fr)`, gridTemplateRows: `repeat(${labels.length}, 1fr)` }}
        >
          {children}
          {length < columns && (
            <div className="rest" style={{ gridColumn: `${length + 1} / ${columns + 1}`, gridRow: `1 / ${labels.length + 1}` }}>
              <span>{t('sequencer.end', { size: sizeText(length) })}</span>
            </div>
          )}
          <div className="playhead" ref={this.playhead} style={{ width: `${100 / columns}%` }} />
        </div>
      </div>
    )
  }
}
