import React, { PureComponent } from 'react'

import Button from '../components/Button/Button.jsx'
import DebugView from './DebugView.jsx'

// Оболочка: экран запуска (браузер требует жест пользователя для звука),
// затем отладочный экран фундамента. Финальный визуал — этап 6.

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
    if (e.code === 'Space' && this.state.room === 'engine') {
      e.preventDefault()
      this.toggle()
    }
  }

  handleStartClick = async () => {
    await this.props.engine.start()
    this.setState({ room: 'engine', running: true })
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

    return (
      <DebugView
        engine={engine}
        patches={patches}
        running={running}
        onToggle={this.toggle}
      />
    )
  }
}
