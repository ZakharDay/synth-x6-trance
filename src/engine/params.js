// Реестр модулируемых параметров голосов, эффектов и микшера.
// Голос регистрирует параметр под путём 'voice.param' (например 'acid.cutoff'),
// а движок модуляции присылает ему нормированное значение 0…1.
//
// spec: {
//   min, max,          — реальный диапазон
//   curve,             — 'linear' | 'exp' (для частот и времени)
//   base,              — авторское значение 0…1 без модуляции
//   apply(value, time) — применить реальное значение к узлу Tone в момент time
// }

function mapNormalized(norm, { min, max, curve }) {
  if (curve === 'exp') {
    return min * Math.pow(max / min, norm)
  }

  return min + (max - min) * norm
}

function createParamRegistry() {
  const params = new Map()

  function register(path, spec) {
    if (params.has(path)) {
      throw new Error(`Параметр ${path} уже зарегистрирован`)
    }

    params.set(path, { curve: 'linear', base: 0.5, ...spec })
  }

  function get(path) {
    return params.get(path)
  }

  function has(path) {
    return params.has(path)
  }

  function paths() {
    return [...params.keys()]
  }

  return { register, get, has, paths }
}

export { createParamRegistry, mapNormalized }
