import { createRef, PureComponent } from 'react'

import type { Engine } from '../../engine/engine.ts'
import { positionText, setText, type Moment } from '../../ui/moment.ts'

// Подпись патча: прибор, версия, название; справа — где мы в форме

type Props = { engine: Engine; position?: boolean }

export default class Caption extends PureComponent<Props> {
  position = createRef<HTMLSpanElement>()

  draw({ frame }: Moment) {
    if (frame) setText(this.position.current, positionText(frame))
  }

  render() {
    const { engine, position } = this.props
    const { id, title } = engine.patch.meta

    return (
      <div className="Caption">
        <span>
          synth-x6-trance{' '}
          <i>
            {id} · {title}
          </i>
        </span>
        {position && <span ref={this.position}>—</span>}
      </div>
    )
  }
}
