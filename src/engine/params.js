// Реестр модулируемых параметров голосов, эффектов и микшера.
// Голос регистрирует параметр под путём 'voice.param' (например 'bass.cutoff'),
// а движок модуляции присылает ему значение.
//
// spec: {
//   min, max,          — реальный диапазон
//   curve,             — 'linear' | 'exp' (для частот и времени)
//   value,             — авторское значение в реальных единицах (Гц, с, дБ…)
//   apply(value, time) — применить реальное значение к узлу Tone в момент time
// }
// Реестр хранит base — то же авторское значение, но нормированное 0…1:
// к нему прибавляются связи модуляции.

function clamp01(value) {
  return value < 0 ? 0 : value > 1 ? 1 : value
}

function mapNormalized(norm, { min, max, curve }) {
  if (curve === 'exp') {
    return min * Math.pow(max / min, norm)
  }

  return min + (max - min) * norm
}

function normalize(value, { min, max, curve }) {
  if (curve === 'exp') {
    return clamp01(Math.log(value / min) / Math.log(max / min))
  }

  return clamp01((value - min) / (max - min))
}

function createParamRegistry() {
  const params = new Map()

  function register(path, spec) {
    if (params.has(path)) {
      throw new Error(`Параметр ${path} уже зарегистрирован`)
    }

    const param = { curve: 'linear', ...spec }

    if (param.curve === 'exp' && !(param.min > 0)) {
      throw new Error(`${path}: для curve 'exp' нужен min > 0`)
    }

    param.base = normalize(param.value, param)
    params.set(path, param)

    // Сразу выставляем авторское значение
    param.apply(param.value, 0)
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

// Регистрация набора параметров голоса.
// defs — параметры голоса со значениями по умолчанию,
// overrides — значения из патча (voices.<id>.params) в реальных единицах.
function registerVoiceParams(registry, voiceId, defs, overrides = {}) {
  Object.keys(overrides).forEach((name) => {
    if (!defs[name]) {
      console.warn(`[patch] у голоса ${voiceId} нет параметра ${name}`)
    }
  })

  Object.entries(defs).forEach(([name, def]) => {
    registry.register(`${voiceId}.${name}`, {
      ...def,
      value: overrides[name] ?? def.value
    })
  })
}

export { createParamRegistry, registerVoiceParams, mapNormalized, normalize }
