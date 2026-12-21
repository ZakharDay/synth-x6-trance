import { createRef, PureComponent } from 'react'

import { midiToNote, quantize, type NoteRange } from '../../engine/music.ts'
import type { VoiceSpec } from '../../schema/sound.ts'
import { setText, type Moment } from '../../ui/moment.ts'
import Knob from '../Knob/Knob.tsx'
import Tile, { type TileShell } from '../Tile/Tile.tsx'
import TileHead from '../TileHead/TileHead.tsx'

// Голос: вспышка на удар, ручки модулируемых параметров, внизу — шина.
// Если ноту голосу даёт модулятор, рядом с шиной — нота последнего удара

type Props = {
  shell: TileShell
  id: string
  spec: VoiceSpec
  // Параметры на ручках: 'acid.cutoff'
  knobs: string[]
  // Модулятор, который даёт ноту, и её лад
  note?: { source: string; range: NoteRange }
}

const HIT_TIME = 0.16

export default class VoiceTile extends PureComponent<Props> {
  tile = createRef<Tile>()
  foot = createRef<HTMLDivElement>()
  knobs: (Knob | null)[] = []

  draw({ engine, frame, form }: Moment) {
    const tile = this.tile.current
    if (!frame || !tile) return

    const { id, spec, knobs, note } = this.props
    const hit = Math.max(0, 1 - engine.sinceHit(id) / HIT_TIME)
    tile.set('--hit', hit)
    tile.toggle('is-silent', Boolean(form && !form.active.has(id)))
    tile.drawTouch(frame)

    if (note && hit > 0.85) {
      setText(this.foot.current, `${spec.channel.bus ?? ''} · ${midiToNote(quantize(frame.values[note.source]!, note.range))}`)
    }

    knobs.forEach((path, i) => {
      const target = frame.targets[path]
      if (target) this.knobs[i]?.set(target.norm)
    })
  }

  render() {
    const { shell, spec, knobs } = this.props

    return (
      <Tile {...shell} className="VoiceTile" ref={this.tile}>
        <TileHead name={spec.name} meta={spec.type} />
        <div className="body">
          <div className="hit" />
          <div className="knobs">
            {knobs.map((path, i) => (
              <Knob key={path} label={path.split('.')[1]!} ref={(knob) => void (this.knobs[i] = knob)} />
            ))}
          </div>
        </div>
        <div className="foot" ref={this.foot}>
          {spec.channel.bus ?? 'master'}
        </div>
      </Tile>
    )
  }
}
