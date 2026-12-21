import React from 'react'
import { createRoot } from 'react-dom/client'

import { createEngine } from './engine/engine.ts'
import { listPatches, resolvePatchFromUrl } from './patches/index.ts'

import App from './ui/App.jsx'
import { setLabels } from './ui/labels.ts'

const root = createRoot(document.getElementById('root'))

try {
  const { patch, seed } = resolvePatchFromUrl()
  const engine = createEngine(patch, { seed })
  setLabels(engine.patch.ui?.labels)

  // Для отладки из консоли при локальной разработке
  if (window.location.hostname === 'localhost') window.engine = engine

  root.render(<App engine={engine} patches={listPatches()} />)
} catch (error) {
  console.error(error)
  root.render(<pre className="PatchError">{error.message}</pre>)
}
