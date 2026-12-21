import { createRef, PureComponent } from 'react'

import { modulatorMeta } from '../../ui/glyphs.ts'
import { setText, type Moment } from '../../ui/moment.ts'
import Bar from '../Bar/Bar.tsx'
import { noteSourceText, type ModulatorTileProps } from '../LfoTile/LfoTile.tsx'
import Tile from '../Tile/Tile.tsx'
import TileHead from '../TileHead/TileHead.tsx'

// Turing-петля: биты регистра. Если она задаёт ноты, видно, какую сейчас

export default class TuringTile extends PureComponent<ModulatorTileProps> {
  tile = createRef<Tile>()
  bits = createRef<HTMLDivElement>()
  value = createRef<HTMLSpanElement>()
  extra = createRef<HTMLSpanElement>()
  shown = ''

  draw({ frame, flashes }: Moment) {
    const tile = this.tile.current
    if (!frame || !tile) return

    const { spec, notes } = this.props
    const value = frame.values[spec.id]!
    const bits = frame.extras[spec.id]?.bits

    tile.set('--v', value)
    tile.set('--flash', flashes[spec.id] ?? 0)
    tile.drawTouch(frame)
    setText(this.value.current, value.toFixed(2))
    if (notes) setText(this.extra.current, noteSourceText(value, notes))

    if (bits && bits.join('') !== this.shown) {
      this.shown = bits.join('')
      Array.from(this.bits.current?.children ?? []).forEach((bit, i) => bit.classList.toggle('is-on', bits[i] === 1))
    }
  }

  render() {
    const { shell, spec } = this.props

    return (
      <Tile {...shell} className="TuringTile" ref={this.tile}>
        <TileHead name={spec.name} meta={modulatorMeta(spec)} />
        <div className="bits" ref={this.bits}>
          {Array.from({ length: Number(spec.length) }, (_, i) => (
            <span key={i} className="bit" />
          ))}
        </div>
        <div className="readout">
          <span ref={this.value}>—</span>
          <span className="extra" ref={this.extra}>
            {spec.label}
          </span>
        </div>
        <Bar />
      </Tile>
    )
  }
}
