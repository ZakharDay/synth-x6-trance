import { createRef, PureComponent } from 'react'

// Ручка параметра: дуга — где значение внутри диапазона. Только показывает

type Props = { label: string; title?: string }

export default class Knob extends PureComponent<Props> {
  root = createRef<HTMLDivElement>()
  value = createRef<SVGCircleElement>()

  // Доля диапазона 0…1 и подсказка с точным значением
  set(value: number, title?: string) {
    if (this.value.current) this.value.current.style.strokeDashoffset = String(100 - value * 100)
    if (title && this.root.current && this.root.current.title !== title) this.root.current.title = title
  }

  render() {
    const { label, title } = this.props

    return (
      <div className="Knob" ref={this.root} title={title}>
        <svg viewBox="-14 -14 28 28">
          <circle className="track" r="11" pathLength="100" />
          <circle className="value" r="11" pathLength="100" ref={this.value} />
        </svg>
        <span>{label}</span>
      </div>
    )
  }
}
