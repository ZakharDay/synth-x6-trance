import { createRef, PureComponent } from 'react'

import { euclidHit } from '../../types/modulators/euclid.ts'
import { modulatorMeta } from '../../ui/glyphs.ts'
import { setText, type Moment } from '../../ui/moment.ts'
import Bar from '../Bar/Bar.tsx'
import type { ModulatorTileProps } from '../LfoTile/LfoTile.tsx'
import Tile from '../Tile/Tile.tsx'
import TileHead from '../TileHead/TileHead.tsx'

// Евклидов ритм: шаги по кругу, яркие — удары, обведён текущий

export default class EuclidTile extends PureComponent<ModulatorTileProps> {
  tile = createRef<Tile>()
  steps = createRef<SVGSVGElement>()
  extra = createRef<HTMLSpanElement>()
  shown = ''

  draw({ frame, flashes }: Moment) {
    const tile = this.tile.current
    if (!frame || !tile) return

    const { spec } = this.props
    const count = Number(spec.steps)
    const pulses = frame.extras[spec.id]?.pulses ?? 0
    const current = Math.round(frame.phases[spec.id]! * count) % count

    tile.set('--v', frame.values[spec.id]!)
    tile.set('--flash', flashes[spec.id] ?? 0)
    tile.drawTouch(frame)

    const key = `${pulses}:${current}`
    if (key === this.shown) return
    this.shown = key

    Array.from(this.steps.current?.children ?? []).forEach((dot, i) => {
      dot.classList.toggle('is-hit', euclidHit(i, pulses, count) === 1)
      dot.classList.toggle('is-current', i === current)
    })
    setText(this.extra.current, `${pulses} / ${count}`)
  }

  render() {
    const { shell, spec } = this.props
    const count = Number(spec.steps)

    return (
      <Tile {...shell} className="EuclidTile" ref={this.tile}>
        <TileHead name={spec.name} meta={modulatorMeta(spec)} />
        <svg className="ring" viewBox="-50 -50 100 100" ref={this.steps}>
          {Array.from({ length: count }, (_, i) => {
            const angle = (i / count - 0.25) * 2 * Math.PI
            return <circle key={i} className="step" cx={30 * Math.cos(angle)} cy={30 * Math.sin(angle)} r="3.4" />
          })}
        </svg>
        <div className="readout">
          <span ref={this.extra}>—</span>
        </div>
        <Bar />
      </Tile>
    )
  }
}
