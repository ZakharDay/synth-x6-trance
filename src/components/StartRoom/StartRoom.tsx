import { PureComponent } from 'react'

import Button from '../Button/Button.tsx'

// Экран входа: браузер включает звук только после жеста

type Props = { patch: string; onStart(): void }

export default class StartRoom extends PureComponent<Props> {
  render() {
    const { patch, onStart } = this.props

    return (
      <div className="StartRoom">
        <div className="title">synth-x6-trance</div>
        <div className="patch">{patch}</div>
        <Button text="Start" handleClick={onStart} />
      </div>
    )
  }
}
