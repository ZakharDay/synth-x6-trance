import { createRef, PureComponent } from 'react'

import { t } from '../../ui/labels.ts'
import type { Moment } from '../../ui/moment.ts'
import MixerStrip from '../MixerStrip/MixerStrip.tsx'
import type { TileShell } from '../Tile/Tile.tsx'

// Полоса шины: под фейдером — приседание от бочки, если шина в нём участвует

type Props = { shell: TileShell; id: string; onMute(id: string): void }

export default class BusStrip extends PureComponent<Props> {
  strip = createRef<MixerStrip>()

  draw({ engine }: Moment) {
    const state = engine.mixer.busState(this.props.id)
    if (!state) return
    this.strip.current?.draw({ ...state, status: state.muted ? 'off' : state.level > -60 ? 'on' : 'quiet' })
  }

  render() {
    const { shell, id, onMute } = this.props
    const { buses, sidechain } = shell.engine.patch.mix
    const duck = sidechain?.buses.includes(id) ? { source: sidechain.source, depth: Math.round(sidechain.depth * 100) } : null

    return (
      <MixerStrip
        shell={shell}
        className="BusStrip"
        ref={this.strip}
        name={[t('tiles.bus'), id]}
        author={buses[id]?.volume ?? 0}
        status
        muteTitle={t('tiles.muteBus')}
        onMute={() => onMute(id)}
      >
        <div className="note" title={duck ? t('tiles.sidechain', duck) : undefined}>
          {duck ? `sc ← ${duck.source} ${duck.depth}%` : '\u00a0'}
        </div>
      </MixerStrip>
    )
  }
}
