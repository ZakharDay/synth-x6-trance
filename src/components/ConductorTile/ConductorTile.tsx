import { createRef, PureComponent } from 'react'

import { t } from '../../ui/labels.ts'
import { positionText, setText, type Moment } from '../../ui/moment.ts'
import Bar from '../Bar/Bar.tsx'
import SectionStrip from '../SectionStrip/SectionStrip.tsx'
import Tile, { type TileShell } from '../Tile/Tile.tsx'
import TileHead from '../TileHead/TileHead.tsx'

// Дирижёр: полоса секций с курсором, текущая секция, грув, аккорд, режим
// (нарастание, сбивка) и энергия цикла. Кабели от него идут к голосам,
// которыми он управляет сам

type Props = { shell: TileShell }

export default class ConductorTile extends PureComponent<Props> {
  tile = createRef<Tile>()
  strip = createRef<SectionStrip>()
  position = createRef<HTMLSpanElement>()
  section = createRef<HTMLElement>()
  groove = createRef<HTMLElement>()
  chord = createRef<HTMLElement>()
  mode = createRef<HTMLSpanElement>()
  energy = createRef<HTMLElement>()

  draw(moment: Moment) {
    const { frame, form, step } = moment
    if (!frame) return

    this.strip.current?.draw(moment)
    setText(this.position.current, positionText(frame))

    if (form) {
      setText(this.section.current, frame.structure.phaseName)
      setText(this.energy.current, form.energy.toFixed(2))
      setText(this.mode.current, form.mode ? t(`modes.${form.mode}`) : '')
      this.tile.current?.set('--v', form.energy)
    }
    if (step) {
      setText(this.groove.current, step.groove)
      setText(this.chord.current, step.chord)
    }
  }

  render() {
    const { shell } = this.props

    return (
      <Tile {...shell} className="ConductorTile" ref={this.tile}>
        <TileHead inline name={t('tiles.conductor')} meta={t('tiles.conductorMeta')}>
          <span className="position" ref={this.position}>
            —
          </span>
        </TileHead>
        <SectionStrip ref={this.strip} engine={shell.engine} />
        <div className="now">
          <span>{t('tiles.section')}</span>
          <b ref={this.section}>—</b>
          <span>{t('tiles.groove')}</span>
          <b ref={this.groove}>—</b>
          <span>{t('tiles.chord')}</span>
          <b ref={this.chord}>—</b>
          <span className="mode" ref={this.mode} />
          <span className="energy">{t('tiles.energy')}</span>
          <b ref={this.energy}>—</b>
        </div>
        <Bar />
      </Tile>
    )
  }
}
