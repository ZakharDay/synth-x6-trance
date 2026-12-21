import { createRef, PureComponent } from 'react'

import { clamp01, dbToNorm } from '../../ui/moment.ts'
import { t } from '../../ui/labels.ts'
import Meter from '../Meter/Meter.tsx'

// Уровень и фейдер полосы микшера: слева метр, справа дорожка с метками —
// громкость из патча (автор) и текущая, после дирижёра и модуляции

// Шкала фейдера: −40…0 дБ снизу вверх
const FLOOR = -40

export function faderPosition(db: number): number {
  return clamp01((db - FLOOR) / -FLOOR)
}

type Props = { author: number }

export default class Fader extends PureComponent<Props> {
  meter = createRef<Meter>()
  live = createRef<HTMLDivElement>()

  // Громкость фейдера и уровень сигнала, дБ
  set(volume: number, level: number) {
    this.meter.current?.set(dbToNorm(level))
    if (this.live.current) this.live.current.style.bottom = `${(faderPosition(volume) * 100).toFixed(1)}%`
  }

  render() {
    const { author } = this.props

    return (
      <div className="Fader">
        <Meter ref={this.meter} />
        <div className="track">
          <div
            className="mark author"
            style={{ bottom: `${faderPosition(author) * 100}%` }}
            title={t('tiles.authorVolume', { volume: author })}
          />
          <div className="mark live" ref={this.live} />
        </div>
      </div>
    )
  }
}
