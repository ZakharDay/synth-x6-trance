import { Component, type PointerEvent, type Ref } from 'react'

import { noteStartAt, placeNote, readNotes, removeNote, rowAt, stretchNote, toggleMark, type Note } from '../../ui/melody.ts'
import StepGrid, { cellClass } from '../StepGrid/StepGrid.tsx'

// Пианоролл мелодии и аккорда: строки — ступени. Клик по пустой клетке ставит
// ноту, протяжка вправо задаёт длину, клик по началу ноты убирает её, клик
// по хвосту укорачивает. Инструменты «акцент» и «глайд» переключают ^ и ~

export const TOOLS = ['note', 'accent', 'slide'] as const
export type Tool = (typeof TOOLS)[number]

type Row = { row: string; label: string }

type Props = {
  gridRef: Ref<StepGrid>
  tokens: string[]
  rows: Row[]
  columns: number
  tool: Tool
  onChange(tokens: string[]): void
}

// Нота, которую сейчас тянут: base — мелодия на момент нажатия
type Drag = { anchor: number; base: string[]; removeOnUp: boolean; moved: boolean }

export default class PianoRoll extends Component<Props> {
  drag: Drag | null = null

  componentDidMount() {
    window.addEventListener('pointerup', this.handleUp)
  }

  componentWillUnmount() {
    window.removeEventListener('pointerup', this.handleUp)
  }

  handleDown(event: PointerEvent, index: number, row: string) {
    event.preventDefault()
    const { tool, onChange } = this.props
    const tokens = [...this.props.tokens]
    const start = noteStartAt(tokens, index)
    const ownNote = start >= 0 && rowAt(tokens, start) === row

    if (tool !== 'note') {
      if (!ownNote) return
      toggleMark(tokens, start, tool === 'accent' ? '^' : '~')
      onChange(tokens)
      return
    }

    // Клик по хвосту укорачивает ноту до этого шага
    if (ownNote && index !== start) stretchNote(tokens, start, index)
    if (!ownNote) placeNote(tokens, index, row)

    // Клик по началу ноты убирает её, протяжка меняет длину
    this.drag = { anchor: ownNote ? start : index, base: tokens, removeOnUp: ownNote && index === start, moved: false }
    onChange(tokens)
  }

  handleEnter(index: number) {
    const drag = this.drag
    if (!drag || index < drag.anchor) return

    drag.moved = true
    const tokens = [...drag.base]
    stretchNote(tokens, drag.anchor, index)
    this.props.onChange(tokens)
  }

  handleUp = () => {
    const drag = this.drag
    this.drag = null
    if (!drag?.removeOnUp || drag.moved) return

    const tokens = [...drag.base]
    removeNote(tokens, drag.anchor)
    this.props.onChange(tokens)
  }

  render() {
    const { gridRef, tokens, rows, columns } = this.props

    // Что в каждой клетке: начало ноты, хвост, пусто
    const cells = new Map<string, Note>()
    readNotes(tokens).forEach((note) => {
      for (let i = 0; i < note.length; i++) cells.set(`${note.row}:${note.start + i}`, note)
    })

    return (
      <StepGrid ref={gridRef} wide labels={rows.map(({ label }) => label)} columns={columns} length={tokens.length}>
        {rows.flatMap(({ row }, r) =>
          tokens.map((_, i) => {
            const note = cells.get(`${row}:${i}`)
            return (
              <div
                key={`${r}:${i}`}
                className={cellClass(
                  i,
                  note && (i === note.start ? 'is-on' : 'is-tie'),
                  note?.accent && 'is-accent',
                  note?.slide && i === note.start + note.length - 1 && 'is-slide'
                )}
                style={{ gridRow: r + 1, gridColumn: i + 1 }}
                onPointerDown={(e) => this.handleDown(e, i, row)}
                onPointerEnter={() => this.handleEnter(i)}
              />
            )
          })
        )}
      </StepGrid>
    )
  }
}
