import { createRef, PureComponent } from 'react'

import { modulatorMeta } from '../../ui/glyphs.ts'
import { setText, type Moment } from '../../ui/moment.ts'
import Bar from '../Bar/Bar.tsx'
import type { ModulatorTileProps } from '../LfoTile/LfoTile.tsx'
import Tile from '../Tile/Tile.tsx'
import TileHead from '../TileHead/TileHead.tsx'

// Кубик: грань вспыхивает, когда выпало событие

export default class DiceTile extends PureComponent<ModulatorTileProps> {
  tile = createRef<Tile>()
  value = createRef<HTMLSpanElement>()

  draw({ frame, flashes }: Moment) {
    const tile = this.tile.current
    if (!frame || !tile) return

    const { id } = this.props.spec
    tile.set('--v', frame.values[id]!)
    tile.set('--flash', flashes[id] ?? 0)
    tile.drawTouch(frame)
    setText(this.value.current, frame.values[id]!.toFixed(2))
  }

  render() {
    const { shell, spec } = this.props

    return (
      <Tile {...shell} className="DiceTile" ref={this.tile}>
        <TileHead name={spec.name} meta={modulatorMeta(spec)} />
        <div className="dice">
          <div className="face" />
        </div>
        <div className="readout">
          <span ref={this.value}>—</span>
          <span className="extra">{spec.label}</span>
        </div>
        <Bar />
      </Tile>
    )
  }
}
