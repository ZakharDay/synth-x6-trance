import 'react'

// CSS-переменные в style: { '--v': 0.5 }
declare module 'react' {
  interface CSSProperties {
    [variable: `--${string}`]: string | number | undefined
  }
}
