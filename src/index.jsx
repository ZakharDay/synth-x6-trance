import React from 'react'
import { createRoot } from 'react-dom/client'

import { createEngine } from './engine/engine.ts'
import { measure } from './tools/measure.ts'
import { listPatches, resolvePatchFromUrl } from './patches/index.ts'

import App from './ui/App.jsx'
import { setLabels } from './ui/labels.ts'

const root = createRoot(document.getElementById('root'))

try {
  const { patch, seed } = resolvePatchFromUrl()
  const engine = createEngine(patch, { seed })
  setLabels(engine.patch.ui?.labels)

  // Для отладки из консоли при локальной разработке
  if (window.location.hostname === 'localhost') {
    window.engine = engine
    // Замер громкости без динамиков: await measure({ section: 'fire' })
    window.measure = (options) => measure(patch, { seed, ...options })
  }

  root.render(<App engine={engine} patches={listPatches()} />)
} catch (error) {
  console.error(error)
  root.render(<pre className="PatchError">{error.message}</pre>)
}
