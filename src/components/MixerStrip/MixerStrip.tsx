import { createRef, PureComponent, type ReactNode } from 'react'

import { t } from '../../ui/labels.ts'
import { classes, setText } from '../../ui/moment.ts'
import Fader from '../Fader/Fader.tsx'
import MuteButton from '../MuteButton/MuteButton.tsx'
import Tile, { type TileShell } from '../Tile/Tile.tsx'

// Полоса микшера — общее у канала, шины и возврата: имя, громкость, фейдер
// с уровнем, состояние и кнопка mute. Остальное (панорама, отправки, ручки)
// каждая полоса кладёт под фейдер сама

export type StripStatus = 'on' | 'silent' | 'muted' | 'off' | 'quiet'

type Props = {
  shell: TileShell
  className: string
  // Имя в одну строку или в две: «Шина» / «drums»
  name: string | [string, string]
  // Громкость из патча, дБ
  author: number
  muteTitle: string
  // Показывать ли состояние словом
  status?: boolean
  onMute(): void
  children?: ReactNode
}

export default class MixerStrip extends PureComponent<Props> {
  tile = createRef<Tile>()
  volume = createRef<HTMLDivElement>()
  fader = createRef<Fader>()
  status = createRef<HTMLDivElement>()
  mute = createRef<MuteButton>()

  draw({ volume, level, status }: { volume: number; level: number; status: StripStatus }) {
    const off = status === 'off'
    this.fader.current?.set(volume, level)
    // −69 дБ и ниже — дирижёр увёл голос в тишину
    setText(this.volume.current, off || volume <= -69 ? '−∞' : volume.toFixed(1))
    this.tile.current?.setStatus(status === 'quiet' ? 'silent' : status)
    this.mute.current?.set(off)
    setText(this.status.current, t(`states.${status}`))
  }

  render() {
    const { shell, className, name, author, muteTitle, status, onMute, children } = this.props

    return (
      <Tile {...shell} className={classes('MixerStrip', className)} ref={this.tile}>
        {typeof name === 'string' ? (
          <div className="name">{name}</div>
        ) : (
          <div className="name two">
            <span>{name[0]}</span>
            <span>{name[1]}</span>
          </div>
        )}
        <div className="volume" ref={this.volume}>
          —
        </div>
        <Fader ref={this.fader} author={author} />
        {children}
        {status && (
          <div className="status" ref={this.status}>
            —
          </div>
        )}
        <MuteButton ref={this.mute} title={muteTitle} onClick={onMute} />
      </Tile>
    )
  }
}
