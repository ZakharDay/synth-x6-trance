import { createRef, PureComponent } from 'react'

// Кнопка mute: включена — канал, шина или возврат выключены вручную

type Props = { title: string; onClick(): void }

export default class MuteButton extends PureComponent<Props> {
  root = createRef<HTMLButtonElement>()

  set(muted: boolean) {
    this.root.current?.classList.toggle('is-on', muted)
  }

  render() {
    const { title, onClick } = this.props

    return (
      <button type="button" className="MuteButton" ref={this.root} title={title} onClick={onClick}>
        M
      </button>
    )
  }
}
