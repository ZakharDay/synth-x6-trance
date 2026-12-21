import { createRef, PureComponent } from 'react'

import type { GateRule } from '../../schema/form.ts'
import type { ModulatorSpec } from '../../schema/modulators.ts'
import { shapes } from '../../types/modulators/lfo.ts'
import { formatBars } from '../../ui/glyphs.ts'
import { t } from '../../ui/labels.ts'
import { setText, type Moment } from '../../ui/moment.ts'
import Bar from '../Bar/Bar.tsx'
import Tile, { type TileShell } from '../Tile/Tile.tsx'
import TileHead from '../TileHead/TileHead.tsx'

// Цикл энергии (LFO, который слушает дирижёр): кривая энергии E за весь
// цикл, курсор — где мы сейчас, пунктиры — пороги, по которым дирижёр
// открывает слои

const WIDTH = 100
const HEIGHT = 56

function yOf(value: number): number {
  return HEIGHT - 2 - value * (HEIGHT - 6)
}

type Props = { shell: TileShell; spec: ModulatorSpec; gates?: Record<string, GateRule> }

export default class EnergyTile extends PureComponent<Props> {
  tile = createRef<Tile>()
  cursor = createRef<SVGLineElement>()
  value = createRef<HTMLSpanElement>()

  draw({ frame, flashes }: Moment) {
    const { spec } = this.props
    if (!frame) return

    const value = frame.values[spec.id]!
    this.tile.current?.set('--v', value)
    this.tile.current?.set('--flash', flashes[spec.id] ?? 0)

    const x = ((((frame.phases[spec.id]! - Number(spec.phase ?? 0) + 1) % 1) * WIDTH)).toFixed(2)
    this.cursor.current?.setAttribute('x1', x)
    this.cursor.current?.setAttribute('x2', x)
    setText(this.value.current, `E ${value.toFixed(2)}`)
  }

  render() {
    const { shell, spec, gates = {} } = this.props
    const shape = shapes[spec.shape as keyof typeof shapes] ?? shapes.sine

    const points = Array.from({ length: 65 }, (_, i) => {
      const raw = i / 64 + Number(spec.phase ?? 0)
      return `${((i / 64) * WIDTH).toFixed(1)},${yOf(shape(raw - Math.floor(raw))).toFixed(1)}`
    })

    const thresholds = Object.entries(gates).flatMap(([layer, rule]) =>
      'above' in rule ? [{ layer: layer.split('.')[0]!, value: rule.above }] : []
    )

    return (
      <Tile {...shell} className="EnergyTile" ref={this.tile}>
        <TileHead name={spec.name} meta={`${formatBars(spec.period)} · E 0…1`} />
        <svg className="plot" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none">
          {thresholds.map(({ layer, value }) => (
            <g key={layer} className="gate">
              <line x1="0" x2={WIDTH} y1={yOf(value)} y2={yOf(value)} />
            </g>
          ))}
          <polyline className="curve" points={points.join(' ')} />
          <line className="cursor" ref={this.cursor} x1="0" x2="0" y1="0" y2={HEIGHT} />
        </svg>
        <div className="gates">
          {thresholds.map(({ layer, value }) => (
            <span key={layer} title={t('tiles.energyOpens', { layer, value })}>
              {layer} {value}
            </span>
          ))}
        </div>
        <div className="readout">
          <span ref={this.value}>—</span>
        </div>
        <Bar />
      </Tile>
    )
  }
}
