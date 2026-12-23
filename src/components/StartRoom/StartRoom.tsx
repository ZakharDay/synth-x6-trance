import { PureComponent } from 'react'

import type { PatchLink } from '../App/App.tsx'
import Button from '../Button/Button.tsx'

// Экран входа: браузер включает звук только после жеста.
// Здесь же выбор патча: текущий — текстом, остальные — ссылками.

type Props = { current: string; patches: PatchLink[]; onStart(): void }

export default class StartRoom extends PureComponent<Props> {
  render() {
    const { current, patches, onStart } = this.props

    return (
      <div className="StartRoom">
        <div className="title">web-synth-system</div>
        <Button text="Start" handleClick={onStart} />
        <nav className="patches">
          {patches.map(({ id, title }) =>
            id === current ? (
              <span key={id} aria-current="page">
                {id} · {title}
              </span>
            ) : (
              <a key={id} href={`?patch=${id}`}>
                {id} · {title}
              </a>
            )
          )}
        </nav>
      </div>
    )
  }
}
