import { modulatorTypes } from './mod/index.js'

// Проверка файла патча до запуска. Ошибки останавливают сборку сущности,
// предупреждения только выводятся в консоль.

const required = {
  lfo: ['shape', 'period'],
  smoothRandom: ['period'],
  sampleHold: ['sources', 'interval'],
  turing: ['length', 'stepsPerBar'],
  euclid: ['steps', 'stepsPerBar'],
  dice: ['stepsPerBar'],
  audioLfo: ['hz']
}

function validatePatch(patch) {
  const errors = []
  const warnings = []

  if (!patch.meta?.id) errors.push('meta.id не задан')
  if (!(patch.meta?.bpm > 0)) errors.push('meta.bpm должен быть > 0')

  // Модуляторы
  const ids = new Set()

  patch.modulators.forEach((spec) => {
    if (!spec.id) {
      errors.push('модулятор без id')
      return
    }

    if (ids.has(spec.id)) errors.push(`повторяется id модулятора ${spec.id}`)
    ids.add(spec.id)

    if (!modulatorTypes[spec.type]) {
      errors.push(`${spec.id}: неизвестный тип ${spec.type}`)
      return
    }

    required[spec.type].forEach((field) => {
      if (spec[field] === undefined) {
        errors.push(`${spec.id}: не задано поле ${field}`)
      }
    })
  })

  patch.modulators.forEach((spec) => {
    ;(spec.sources ?? []).forEach((source) => {
      if (!ids.has(source)) {
        errors.push(`${spec.id}: источник ${source} не найден`)
      }
    })
  })

  // Связи
  patch.routes.forEach((route, i) => {
    const name = `связь #${i} ${route.from} → ${route.to}`

    if (!ids.has(route.from)) errors.push(`${name}: нет модулятора ${route.from}`)
    if (typeof route.to !== 'string' || !route.to.includes('.')) {
      errors.push(`${name}: цель должна быть вида 'модуль.параметр'`)
    }
    if (typeof route.amount !== 'number') {
      errors.push(`${name}: amount должен быть числом`)
    }
    if (route.mode && !['bi', 'uni'].includes(route.mode)) {
      errors.push(`${name}: mode должен быть 'bi' или 'uni'`)
    }
  })

  // Фазы должны покрывать цикл без дыр
  const { cycleBars, phases } = patch.structure ?? {}

  if (!(cycleBars > 0)) errors.push('structure.cycleBars должен быть > 0')

  if (!phases?.length) {
    errors.push('structure.phases пуст')
  } else {
    let cursor = 0

    phases.forEach((phase) => {
      if (phase.bars[0] !== cursor) {
        errors.push(`фаза ${phase.id} начинается с ${phase.bars[0]}, ожидалось ${cursor}`)
      }
      cursor = phase.bars[1]
    })

    if (cursor !== cycleBars) {
      errors.push(`фазы заканчиваются на ${cursor}, а цикл — ${cycleBars} тактов`)
    }
  }

  return { errors, warnings }
}

export { validatePatch }
