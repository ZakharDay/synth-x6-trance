import { createRef, PureComponent } from 'react'

import { normalize } from '../../engine/params.ts'
import { returnParams } from '../../types/effects/index.ts'
import { t } from '../../ui/labels.ts'
import type { Moment } from '../../ui/moment.ts'
import Knob from '../Knob/Knob.tsx'
import MixerStrip from '../MixerStrip/MixerStrip.tsx'
import type { TileShell } from '../Tile/Tile.tsx'

// Возврат эффекта: полоса как у шины, под фейдером — ручки параметров
// цепочки. Какие ручки — knobs возврата в патче (по умолчанию первые два
// параметра цепочки), подписи — из описаний эффектов

type Props = { shell: TileShell; name: string; onMute(name: string): void }

export default class ReturnTile extends PureComponent<Props> {
  strip = createRef<MixerStrip>()
  knobs: (Knob | null)[] = []

  spec = this.props.shell.engine.patch.mix.returns![this.props.name]!
  params = this.knobParams()

  knobParams() {
    const params = returnParams(this.spec)
    const names = this.spec.knobs ?? Object.keys(params).filter((name) => name !== 'level').slice(0, 2)
    return names.map((name) => ({ name, ...params[name]! }))
  }

  draw({ engine }: Moment) {
    const state = engine.mixer.returnState(this.props.name)
    if (!state) return

    this.strip.current?.draw({ ...state, status: state.muted ? 'off' : 'on' })

    // Доля диапазона и подсказка с точным значением
    this.params.forEach((param, i) => {
      const value = param.name === 'level' ? 0.5 : state.values[param.name]
      if (value === undefined) return
      this.knobs[i]?.set(normalize(value, param), `${param.describe ?? param.name}: ${Number(value.toFixed(2))} · ${state.summary}`)
    })
  }

  render() {
    const { shell, name, onMute } = this.props

    return (
      <MixerStrip
        shell={shell}
        className="ReturnTile"
        ref={this.strip}
        name={[t('tiles.return'), name]}
        author={this.spec.volume ?? 0}
        muteTitle={t('tiles.muteReturn')}
        onMute={() => onMute(name)}
      >
        <div className="knobs">
          {this.params.map((param, i) => (
            <Knob key={param.name} label={param.label} title={param.describe} ref={(knob) => void (this.knobs[i] = knob)} />
          ))}
        </div>
      </MixerStrip>
    )
  }
}
