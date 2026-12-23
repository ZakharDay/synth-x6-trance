import { createRef, PureComponent } from 'react'

import type { VoiceSpec } from '../../schema/sound.ts'
import { t } from '../../ui/labels.ts'
import { classes, type Moment } from '../../ui/moment.ts'
import { faderPosition } from '../Fader/Fader.tsx'
import MixerStrip, { type StripStatus } from '../MixerStrip/MixerStrip.tsx'
import type { TileShell } from '../Tile/Tile.tsx'

// Полоса канала голоса: ещё панорама и отправки в эффекты

// Сколько первых букв хватает, чтобы имена возвратов не совпали
function prefixLength(names: string[]): number {
  const longest = Math.max(1, ...names.map((name) => name.length))
  for (let length = 1; length < longest; length++) {
    if (new Set(names.map((name) => name.slice(0, length))).size === names.length) return length
  }
  return longest
}

type Props = { shell: TileShell; id: string; spec: VoiceSpec; returns: string[]; onMute(id: string): void }

export default class ChannelStrip extends PureComponent<Props> {
  strip = createRef<MixerStrip>()
  pan = createRef<HTMLDivElement>()

  draw({ engine, form }: Moment) {
    const { id } = this.props
    const state = engine.mixer.channelState(id)
    if (!state) return

    // Ручной mute важнее всего; дальше — глушит дирижёр, молчит в секции, звучит
    const muted = form && [...form.mutes].some((layer) => layer === id || layer.startsWith(`${id}.`))
    const status: StripStatus = state.muted ? 'off' : muted ? 'muted' : form && !form.active.has(id) ? 'silent' : 'on'

    this.strip.current?.draw({ ...state, status })
    if (this.pan.current) this.pan.current.style.left = `${((state.pan + 1) / 2) * 100}%`
  }

  render() {
    const { shell, id, spec, returns, onMute } = this.props
    const sends = spec.channel.sends ?? {}
    const letters = prefixLength(returns)

    return (
      <MixerStrip
        shell={shell}
        className="ChannelStrip"
        ref={this.strip}
        name={spec.name}
        author={spec.channel.volume ?? 0}
        status
        muteTitle={t('tiles.muteChannel')}
        onMute={() => onMute(id)}
      >
        <div className="pan" title={t('tiles.pan')}>
          <div className="dot" ref={this.pan} />
        </div>
        <div className="sends">
          {returns.map((name) => {
            const volume = sends[name]
            return (
              <div
                key={name}
                className={classes('send', volume === undefined && 'is-off')}
                title={volume === undefined ? t('tiles.noSend', { name }) : t('tiles.send', { name, volume })}
                style={{ '--v': volume === undefined ? 0 : faderPosition(volume) }}
              >
                <span>{name.slice(0, letters)}</span>
                <i />
              </div>
            )
          })}
        </div>
      </MixerStrip>
    )
  }
}
