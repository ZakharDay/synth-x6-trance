import { createRef, PureComponent } from 'react'

import type { EffectSpec } from '../../schema/effects.ts'
import { effectTypes, effectValues } from '../../types/effects/index.ts'
import { t } from '../../ui/labels.ts'
import { dbToNorm, setText, type Moment } from '../../ui/moment.ts'
import Meter from '../Meter/Meter.tsx'
import Tile, { type TileShell } from '../Tile/Tile.tsx'
import TileHead from '../TileHead/TileHead.tsx'

// Выход: уровень, а справа — звенья цепочки мастера. У звена со сжатием
// (компрессор, лимитер) — полоска «насколько сейчас поджимает», до −6 дБ

const REDUCTION_RANGE = 6

function labelOf(entry: EffectSpec): string {
  return entry.id ?? effectTypes[entry.type]?.short ?? entry.type
}

type Props = { shell: TileShell }

export default class MasterTile extends PureComponent<Props> {
  meter = createRef<Meter>()
  value = createRef<HTMLDivElement>()
  reductions: (HTMLSpanElement | null)[] = []
  bars: (HTMLElement | null)[] = []

  draw({ engine }: Moment) {
    const level = engine.mixer.level()
    this.meter.current?.set(dbToNorm(level))
    setText(this.value.current, Number.isFinite(level) ? `${level.toFixed(1)} dB` : '−∞')

    engine.mixer.masterState().forEach(({ reduction }, i) => {
      const text = this.reductions[i] ?? null
      // Звено без сжатия
      if (reduction === null) return setText(text, '—')

      const raw = Number.isFinite(reduction) ? Math.min(0, reduction) : 0
      const db = raw > -0.05 ? 0 : raw
      setText(text, `${db.toFixed(1)} dB`)
      const bar = this.bars[i]
      if (bar) bar.style.width = `${Math.min(100, (-db / REDUCTION_RANGE) * 100).toFixed(1)}%`
    })
  }

  render() {
    const { shell } = this.props
    const { chain = [], volume = 0 } = shell.engine.patch.mix.master ?? {}

    return (
      <Tile {...shell} className="MasterTile">
        <TileHead name={t('tiles.master')} meta="master" />
        <div className="body">
          <Meter ref={this.meter} />
          <div className="value" ref={this.value}>
            −∞
          </div>
          <div className="chain">
            {chain.map((entry, i) => (
              <div className="link" key={i} title={effectTypes[entry.type]?.describe}>
                <div className="head">
                  <b>{labelOf(entry)}</b>
                  <span ref={(el) => void (this.reductions[i] = el)}>0.0 dB</span>
                </div>
                <div className="reduction">
                  <i ref={(el) => void (this.bars[i] = el)} />
                </div>
                <div>{effectTypes[entry.type]?.summary?.(effectValues(entry)) ?? ''}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="foot">
          {t('tiles.masterVolume', { volume })}
          {chain.map((entry) => ` → ${labelOf(entry)}`).join('')}
        </div>
      </Tile>
    )
  }
}
