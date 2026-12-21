import { PureComponent } from 'react'

// Полоска значения под плиткой и метка касания зрителя. Рисуется из
// CSS-переменных плитки: --v — значение, --touch — сдвиг от касания

export default class Bar extends PureComponent {
  render() {
    return (
      <div className="Bar">
        <div className="fill" />
        <div className="touch" />
      </div>
    )
  }
}
