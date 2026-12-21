import React, { PureComponent } from 'react'

import Button from '../components/Button/Button.jsx'
import Wall from './wall/Wall.jsx'
import DebugView from './DebugView.jsx'

// Оболочка: экран входа (браузер требует жест для звука), затем патч на стене.
// Клавиши: D — отладочный экран, F — полный экран, пробел — play/stop.

export default class App extends PureComponent {
  constructor(props) {
    super(props)

    this.state = {
      room: 'start',
      running: false
    }
  }

  componentDidMount() {
    document.addEventListener('keydown', this.handleKeydown)
  }

  componentWillUnmount() {
    document.removeEventListener('keydown', this.handleKeydown)
  }

  handleKeydown = (e) => {
    const { room } = this.state
    if (room === 'start' || e.metaKey || e.ctrlKey || e.altKey) return

    switch (e.code) {
      case 'Space':
        e.preventDefault()
        this.toggle()
        break

      case 'KeyD':
        this.setState({ room: room === 'debug' ? 'wall' : 'debug' })
        break

      case 'KeyF':
        if (document.fullscreenElement) {
          document.exitFullscreen()
        } else {
          document.documentElement.requestFullscreen?.()
        }
        break
    }
  }

  handleStartClick = async () => {
    await this.props.engine.start()
    this.setState({ room: 'wall', running: true })
  }

  toggle = async () => {
    const { engine } = this.props

    if (engine.isRunning()) {
      engine.stop()
      this.setState({ running: false })
    } else {
      await engine.start()
      this.setState({ running: true })
    }
  }

  render() {
    const { engine, patches } = this.props
    const { room, running } = this.state

    if (room === 'start') {
      return (
        <div className="StartRoom">
          <div className="StartRoom__title">synth-x6-trance</div>
          <div className="StartRoom__patch">
            {engine.patch.meta.id} · {engine.patch.meta.title}
          </div>
          <Button text="Start" handleClick={this.handleStartClick} />
        </div>
      )
    }

    if (room === 'debug') {
      return <DebugView engine={engine} patches={patches} running={running} onToggle={this.toggle} />
    }

    return <Wall engine={engine} />
  }
}
