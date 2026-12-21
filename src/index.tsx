import { createRoot } from 'react-dom/client'

import App from './components/App/App.tsx'
import PatchError from './components/PatchError/PatchError.tsx'
import { createEngine } from './engine/engine.ts'
import { listPatches, resolvePatchFromUrl } from './patches/index.ts'
import { measure, type MeasureOptions } from './tools/measure.ts'
import { setLabels } from './ui/labels.ts'

const root = createRoot(document.getElementById('root')!)

try {
  const { patch, seed } = resolvePatchFromUrl()
  const engine = createEngine(patch, { seed })
  setLabels(engine.patch.ui?.labels)

  // Для отладки из консоли при локальной разработке
  if (window.location.hostname === 'localhost') {
    Object.assign(window, {
      engine,
      // Замер громкости без динамиков: await measure({ section: 'fire' })
      measure: (options?: MeasureOptions) => measure(patch, { seed, ...options })
    })
  }

  root.render(<App engine={engine} patches={listPatches()} />)
} catch (error) {
  console.error(error)
  root.render(<PatchError message={error instanceof Error ? error.message : String(error)} />)
}
