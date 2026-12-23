import { createRef, PureComponent } from 'react'

import { midiToNote, quantize, type NoteRange } from '../../engine/music.ts'
import type { ModulatorSpec } from '../../schema/modulators.ts'
import { modulatorTypes } from '../../types/modulators/index.ts'
import { modulatorMeta, shapeGlyph } from '../../ui/glyphs.ts'
import { setText, type Moment } from '../../ui/moment.ts'
import Bar from '../Bar/Bar.tsx'
import Tile, { type TileShell } from '../Tile/Tile.tsx'
import TileHead from '../TileHead/TileHead.tsx'

// Фазор: точка бежит по кругу с фазой модулятора. Так рисуются LFO,
// плавный рандом, S&H и аудио-LFO. Значок формы — из описания типа (glyph)
// или из спецификации ('spec.shape' — форма LFO)

const RING = 30

// Модулятор задаёт ноты голосу: лад и имя голоса
export type NoteSource = { range: NoteRange; voice: string }

export function noteSourceText(value: number, { range, voice }: NoteSource): string {
  return `${midiToNote(quantize(value, range))} → ${voice.toLowerCase()}`
}

export type ModulatorTileProps = { shell: TileShell; spec: ModulatorSpec; notes?: NoteSource }

export default class LfoTile extends PureComponent<ModulatorTileProps> {
  tile = createRef<Tile>()
  value = createRef<HTMLSpanElement>()
  extra = createRef<HTMLSpanElement>()

  draw({ frame, flashes }: Moment) {
    const tile = this.tile.current
    if (!frame || !tile) return

    const { spec, notes } = this.props
    const value = frame.values[spec.id]!
    const { hz, speed } = frame.extras[spec.id] ?? {}

    tile.set('--v', value)
    tile.set('--flash', flashes[spec.id] ?? 0)
    tile.set('--phase', frame.phases[spec.id]!, 4)
    tile.drawTouch(frame)
    setText(this.value.current, value.toFixed(2))

    // Модулятор отдаёт частоту (аудио-LFO) или ноты другому голосу
    if (hz !== undefined) setText(this.extra.current, `${hz.toFixed(1)} Hz`)
    else if (notes) setText(this.extra.current, noteSourceText(value, notes))
    // LFO идёт быстрее или медленнее своего периода: ×2, ÷2
    else if (speed !== undefined) setText(this.extra.current, speed === 1 ? '' : speed > 1 ? `×${speed}` : `÷${1 / speed}`)
  }

  render() {
    const { shell, spec } = this.props
    const { glyph, view } = modulatorTypes[spec.type]!
    const shape = glyph === 'spec.shape' ? String(spec.shape) : glyph

    return (
      <Tile {...shell} className={`LfoTile ${spec.type}`} ref={this.tile}>
        <TileHead name={spec.name} meta={modulatorMeta(spec)} />
        <svg className="phasor" viewBox="-50 -50 100 100">
          <circle className="ring" r={RING} />
          {shape && <path className="glyph" d={shapeGlyph(shape)} />}
          <g className="hand">
            <line className="line" x1="0" y1="0" x2="0" y2={-RING} />
            <circle className="dot" cy={-RING} r="3.4" />
          </g>
        </svg>
        <div className="readout">
          <span ref={this.value}>—</span>
          {/* У S&H — что он выбирает; частоту и ноты сюда пишет draw */}
          <span className="extra" ref={this.extra}>
            {view === 'hold' ? spec.label : null}
          </span>
        </div>
        <Bar />
      </Tile>
    )
  }
}
