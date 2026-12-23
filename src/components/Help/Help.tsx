import { createRef, PureComponent, type KeyboardEvent as ReactKeyboardEvent } from 'react'

import type { Engine } from '../../engine/engine.ts'
import { classes } from '../../ui/moment.ts'
import { t } from '../../ui/labels.ts'

// Инструкция: значок i и панель под ним — что это такое и как управлять. Закрывается повторным нажатием,
// нажатием мимо и клавишей Esc. Показывает только то, что есть в патче

type Props = { engine: Engine }
type State = { open: boolean }

const REPOSITORY = 'https://github.com/ZakharDay/web-synth-system'
const KEYS = ['space', 'c', 'w', 'd', 'f']

export default class Help extends PureComponent<Props, State> {
  state: State = { open: false }
  root = createRef<HTMLDivElement>()

  componentDidUpdate(_: Props, previous: State) {
    if (previous.open === this.state.open) return
    if (this.state.open) this.listen()
    else this.unlisten()
  }

  componentWillUnmount() {
    this.unlisten()
  }

  listen() {
    document.addEventListener('pointerdown', this.handleOutside)
    document.addEventListener('keydown', this.handleKeydown)
  }

  unlisten() {
    document.removeEventListener('pointerdown', this.handleOutside)
    document.removeEventListener('keydown', this.handleKeydown)
  }

  handleOutside = (event: PointerEvent) => {
    if (!this.root.current?.contains(event.target as Node)) this.setState({ open: false })
  }

  // C убирает верхний ряд — вместе с ним закрывается и панель
  handleKeydown = (event: KeyboardEvent) => {
    if (event.code === 'Escape' || event.code === 'KeyC') this.setState({ open: false })
  }

  // Пробел на значке нажимает его, а не останавливает музыку
  handleButtonKey = (event: ReactKeyboardEvent) => {
    if (event.code === 'Space') event.stopPropagation()
  }

  toggle = () => this.setState(({ open }) => ({ open: !open }))

  render() {
    const { controls, events } = this.props.engine.patch.participation ?? {}
    const { open } = this.state
    const actions = ['hover', controls && 'drag', 'voice', events && 'play', 'section', 'map'].filter(Boolean)

    return (
      <div className="Help" ref={this.root}>
        <button
          type="button"
          className={classes('toggle', open && 'is-open')}
          aria-label={t('help.title')}
          aria-expanded={open}
          title={t('help.title')}
          onMouseDown={(event) => event.preventDefault()}
          onKeyDown={this.handleButtonKey}
          onClick={this.toggle}
        >
          i
        </button>

        {open && (
          <div className="panel">
            <p>{t('help.about')}</p>
            <p>
              {t('help.source')}{' '}
              <a href={REPOSITORY} target="_blank" rel="noreferrer">
                {t('help.repository')}
              </a>
            </p>
            <dl>
              {actions.map((name) => (
                <div key={name} className="line">
                  <dt>{t(`help.actions.${name}.what`)}</dt>
                  <dd>{t(`help.actions.${name}.result`)}</dd>
                </div>
              ))}
              {KEYS.map((name) => (
                <div key={name} className="line key">
                  <dt>
                    <kbd>{t(`help.keys.${name}.what`)}</kbd>
                  </dt>
                  <dd>{t(`help.keys.${name}.result`)}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    )
  }
}
