import { createRef, PureComponent, type PointerEvent, type ReactNode } from 'react'

import type { Engine } from '../../engine/engine.ts'
import type { Frame } from '../../engine/modulation.ts'
import type { WallTile } from '../../ui/geometry.ts'
import { classes } from '../../ui/moment.ts'

// Плитка стены: место, подсказка, касание и наведение. Содержимое и вид
// задают плитки-компоненты, которые её подключают: <Tile {...shell} className="LfoTile">

// Общее для всех плиток — его готовит стена
export type TileShell = {
  engine: Engine
  tile: WallTile
  title?: string
  // Метка в углу: у плитки есть панель (seq, rule, карта)
  mark?: string
  open?: boolean
  playable?: boolean
  // Параметр, который тянут за плитку
  touchPath?: string
  onEnter(key: string): void
  onLeave(): void
  onDown(event: PointerEvent<HTMLElement>, key: string): void
  onMove(event: PointerEvent<HTMLElement>): void
  onUp(event: PointerEvent<HTMLElement>, key: string): void
}

type Props = TileShell & { className: string; children?: ReactNode }

export default class Tile extends PureComponent<Props> {
  root = createRef<HTMLDivElement>()

  // CSS-переменная плитки: из них рисуется её содержимое
  set(name: `--${string}`, value: number, digits = 3) {
    this.root.current?.style.setProperty(name, value.toFixed(digits))
  }

  toggle(name: string, on: boolean) {
    this.root.current?.classList.toggle(name, on)
  }

  // Состояние полосы микшера — для стилей
  setStatus(state: string) {
    if (this.root.current) this.root.current.dataset.state = state
  }

  // Касание зрителя: где сейчас сдвиг внутри авторского диапазона
  drawTouch(frame: Frame) {
    const { engine, touchPath } = this.props
    const control = touchPath && engine.participation.controls[touchPath]
    if (!control) return

    const offset = frame.participation[touchPath] ?? 0
    const [low, high] = control.range
    const amount = offset >= 0 ? (high ? offset / high : 0) : low ? -offset / low : 0

    this.set('--touch', amount)
    this.toggle('is-touched', Math.abs(offset) > 0.002)
  }

  render() {
    const { tile, title, mark, open, playable, touchPath, className, children } = this.props
    const { onEnter, onLeave, onDown, onMove, onUp } = this.props
    const { key, rect } = tile

    return (
      <div
        className={classes('Tile', className, touchPath && 'is-touchable', playable && 'is-playable', mark && 'has-mark', open && 'is-open')}
        ref={this.root}
        data-tile={key}
        data-mark={mark}
        title={title}
        style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
        onPointerEnter={() => onEnter(key)}
        onPointerLeave={onLeave}
        onPointerDown={(e) => onDown(e, key)}
        onPointerMove={onMove}
        onPointerUp={(e) => onUp(e, key)}
        onPointerCancel={(e) => onUp(e, key)}
      >
        {children}
      </div>
    )
  }
}
