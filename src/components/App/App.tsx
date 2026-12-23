import { PureComponent } from 'react'

import type { Engine } from '../../engine/engine.ts'
import { scoreOf } from '../../ui/score.ts'
import DebugView from '../DebugView/DebugView.tsx'
import StartRoom from '../StartRoom/StartRoom.tsx'
import Wall from '../Wall/Wall.tsx'

// Оболочка: экран входа, затем патч на стене.
// Клавиши: C — убрать верхний ряд, W — ширина липкой панели,
// D — отладочный экран, F — полный экран, пробел — play/stop.

export type PatchLink = { id: string; title: string }

type Props = { engine: Engine; patches: PatchLink[] }
type State = { room: 'start' | 'wall' | 'debug'; running: boolean; clean: boolean; narrowBar: boolean }

export default class App extends PureComponent<Props, State> {
  state: State = { room: 'start', running: false, clean: false, narrowBar: false }

  componentDidMount() {
    document.addEventListener('keydown', this.handleKeydown)
    // Партитуру карты дирижёра считаем, пока музыка не играет
    setTimeout(() => scoreOf(this.props.engine))
  }

  componentWillUnmount() {
    document.removeEventListener('keydown', this.handleKeydown)
  }

  handleKeydown = (e: KeyboardEvent) => {
    const { room } = this.state
    if (room === 'start' || e.metaKey || e.ctrlKey || e.altKey) return

    switch (e.code) {
      case 'Space':
        e.preventDefault()
        this.toggle()
        break

      case 'KeyC':
        if (room === 'wall') this.setState(({ clean }) => ({ clean: !clean }))
        break

      case 'KeyW':
        if (room === 'wall') this.setState(({ narrowBar }) => ({ narrowBar: !narrowBar }))
        break

      case 'KeyD':
        this.setState({ room: room === 'debug' ? 'wall' : 'debug' })
        break

      case 'KeyF':
        if (document.fullscreenElement) document.exitFullscreen()
        else document.documentElement.requestFullscreen?.()
        break
    }
  }

  handleStart = async () => {
    await this.props.engine.start()
    this.setState({ room: 'wall', running: true })
  }

  toggle = async () => {
    const { engine } = this.props

    if (engine.isRunning()) engine.stop()
    else await engine.start()

    this.setState({ running: engine.isRunning() })
  }

  render() {
    const { engine, patches } = this.props
    const { room, running, clean, narrowBar } = this.state
    const { id } = engine.patch.meta

    switch (room) {
      case 'start':
        return <StartRoom current={id} patches={patches} onStart={this.handleStart} />
      case 'debug':
        return <DebugView engine={engine} patches={patches} running={running} onToggle={this.toggle} />
      case 'wall':
        return <Wall engine={engine} clean={clean} narrowBar={narrowBar} />
    }
  }
}
