// Подписи интерфейса стены. Значения по умолчанию — русские; патч может
// переопределить любую из них в блоке ui.labels (частично, по тем же ключам).
// В тексте {имя} подставляется значением: t('tiles.cycle', { cycle: 2 }).

export const DEFAULT_LABELS = {
  // Окошко под значком i: что это такое, затем действия и что они делают
  help: {
    title: 'Инструкция',
    about: 'Самоиграющая музыкальная система в браузере. Звук синтезируется на ходу, а трек и эта стена описаны одним файлом, патчем.',
    source: 'Как она устроена и как написать свой трек:',
    repository: 'репозиторий',
    actions: {
      hover: { what: 'Навести на модуль', result: 'показать его связи' },
      drag: { what: 'Тянуть вверх и вниз', result: 'изменить звук модуля, потом он вернётся сам' },
      voice: { what: 'Клик по голосу', result: 'открыть секвенсор' },
      play: { what: 'Клик, где нет seq', result: 'сыграть этот голос' },
      section: { what: 'Клик по секции', result: 'перейти к ней' },
      map: { what: 'Клик по Дирижёру', result: 'карта всего цикла' }
    },
    keys: {
      space: { what: 'Пробел', result: 'стоп и пуск' },
      c: { what: 'C', result: 'убрать или вернуть верхний ряд' },
      w: { what: 'W', result: 'ширина панели при прокрутке' },
      d: { what: 'D', result: 'отладка' },
      f: { what: 'F', result: 'полный экран' }
    }
  },

  wall: {
    position: '{section} · цикл {cycle} · {bar}.{beat}',
    jumpToSection: 'перейти к секции «{name}»',
    drag: 'тяните вверх или вниз: {path}',
    play: 'коснитесь, чтобы сыграть',
    openSequencer: 'клик — секвенсор',
    bars: '{bars} bar'
  },

  tiles: {
    conductor: 'Дирижёр',
    conductorMeta: 'conductor · секции, пороги энергии, нарастания, сбивки',
    section: 'секция',
    groove: 'грув',
    chord: 'аккорд',
    energy: 'энергия',
    clock: 'Часы',
    cycle: 'цикл {cycle} · фраза {phrase}',
    bus: 'Шина',
    return: 'Возврат',
    master: 'Выход',
    masterVolume: 'громкость {volume} dB',
    energyOpens: 'дирижёр открывает {layer} при E > {value}',
    authorVolume: 'громкость в патче {volume} дБ',
    pan: 'панорама',
    noSend: '{name}: нет отправки',
    send: '{name} {volume} дБ',
    sidechain: 'шина приседает от каждого удара {source} на {depth}%',
    muteChannel: 'выключить канал (mute)',
    muteBus: 'выключить шину (mute)',
    muteReturn: 'выключить возврат (mute)'
  },

  // Режим дирижёра на его плитке
  modes: { build: 'нарастание', fill: 'сбивка' },

  // Состояния полос каналов и шин
  states: { on: 'звучит', silent: 'молчит', muted: 'глушит', off: 'mute', quiet: 'тихо' },

  // Метки в углу плиток: секвенсор, правило дирижёра, карта
  marks: { seq: 'seq', rule: 'rule', map: 'карта' },

  lanes: { closed: 'закрытые', open: 'открытые' },
  lanesShort: { closed: 'закр.', open: 'откр.' },

  // Параметры, которые ведут модуляторы; остальные показаны своим именем
  params: {
    cutoff: 'срез',
    lpFrequency: 'срез',
    resonance: 'резонанс',
    vibrato: 'вибрато',
    level: 'громкость',
    pan: 'панорама',
    detune: 'расстройка',
    width: 'ширина',
    drive: 'перегруз',
    decay: 'затухание',
    envDecay: 'затухание',
    feedback: 'повторы',
    roomSize: 'размер',
    rate: 'частота',
    tone: 'тон'
  },

  arpModes: { up: 'вверх', down: 'вниз', updown: 'вверх-вниз', converge: 'к центру', auto: 'авто · {select}' },

  sequencer: {
    title: 'Секвенсор · {name}',
    empty: 'нет секвенций',
    meta: '{size} · грув {groove}',
    inOrder: 'по порядку {order}',
    selectedBy: 'выбирает {select}',
    variant: 'вариант {n}',
    chordRow: 'акк',
    end: 'конец · {size}',
    note: 'нота',
    accent: '^ акцент',
    slide: '~ глайд',
    reset: 'вернуть',
    copy: 'копировать',
    copied: 'скопировано',
    copyFailed: 'не вышло',
    close: 'закрыть',
    pinned: 'закреплено · клик — следить за играющей',
    pin: 'закрепить эту вкладку'
  },

  map: {
    title: 'Карта дирижёра',
    meta: 'портрет цикла {bars} bar · только просмотр',
    played: 'сыграно',
    ahead: 'впереди',
    event: 'играет дирижёр',
    muted: 'глушит',
    curve: 'автоматизация',
    on: 'звучит',
    silent: 'молчит',
    gated: 'закрыт порогом',
    energy: 'энергия',
    place: '{section} · такт {bar}',
    planned: 'по плану {value}',
    unplanned: 'рождается на ходу',
    playsAbove: 'звучит при E > {value}',
    level: ' · {level} дБ',
    levelShort: '{level} дБ'
  },

  rule: {
    title: 'Правило · {name}',
    meta: 'дирижёр · дробь в нарастаниях и сбивки в конце фраз · только просмотр',
    none: 'правило не задаёт этому голосу ударов',
    span: 'такты {from}–{to} · {size} · {hits} ударов',
    hit: 'удар',
    mute: 'глушит',
    muteTitle: 'на это время глушатся слои',
    hitTitle: 'громкость {velocity}',
    doubled: ' · тридцать вторые',
    build: 'дробь → «{section}»',
    buildPlain: 'дробь',
    fill: 'сбивка в конце фразы · {section}',
    bigFill: 'длинная сбивка в конце фразы · {section}',
    riser: 'шумовой подъём {bars} тактов'
  },

  // Подсказки на кабелях
  cables: {
    toChannel: '{id} → канал',
    channelToBus: 'канал {id} → {bus}',
    send: 'посыл {id} → {name}: {volume} дБ',
    energyIn: '{source} → дирижёр (энергия цикла)',
    conductorTo: 'дирижёр → {id}: {why}',
    gateAbove: 'звучит при E > {value}',
    gateBelow: 'звучит при E < {value}',
    riser: 'шумовой подъём',
    roll: 'дробь в нарастании',
    buildMute: 'глушится перед переходом',
    fill: 'сбивка в конце фразы',
    fillMute: 'глушится на сбивке',
    pitch: '{source} задаёт высоту нот → {voice}',
    source: '{source} → {target} (источник)',
    select: '{source} выбирает вариант → {voice}',
    toSequencer: '{source} → секвенсор {voice}',
    fromSequencer: 'секвенсор → {voice}'
  }
}

type Labels = typeof DEFAULT_LABELS
type Tree = { [key: string]: string | Tree }

let current: Labels = DEFAULT_LABELS

function merge(base: Tree, overrides: Tree): Tree {
  const result: Tree = { ...base }
  Object.entries(overrides ?? {}).forEach(([key, value]) => {
    const own = base[key]
    result[key] = own && typeof own === 'object' && value && typeof value === 'object' ? merge(own, value as Tree) : value
  })
  return result
}

// Подписи из патча (ui.labels) поверх значений по умолчанию
export function setLabels(overrides: unknown) {
  current = merge(DEFAULT_LABELS as unknown as Tree, (overrides ?? {}) as Tree) as unknown as Labels
}

// Подпись по пути 'tiles.bus' с подстановкой {имя}
export function t(path: string, vars: Record<string, unknown> = {}): string {
  const value = path.split('.').reduce<unknown>((node, key) => (node as Tree | undefined)?.[key], current)
  const text = typeof value === 'string' ? value : path
  return text.replace(/\{(\w+)\}/g, (_, name: string) => (vars[name] === undefined ? `{${name}}` : String(vars[name])))
}

// Все ключи подписей — для проверки ui.labels в патче
export function labelPaths(tree: Tree = DEFAULT_LABELS as unknown as Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string' ? [`${prefix}${key}`] : labelPaths(value, `${prefix}${key}.`)
  )
}

// Подпись события дирижёра: дробь, сбивка, шумовой подъём
export function rollTitle(event: { kind: string; big?: boolean; section?: string; nextSection?: string | null; bars?: number }): string {
  if (event.kind === 'build') return event.nextSection ? t('rule.build', { section: event.nextSection }) : t('rule.buildPlain')
  if (event.kind === 'fill') return t(event.big ? 'rule.bigFill' : 'rule.fill', { section: event.section ?? '' })
  if (event.kind === 'riser') return t('rule.riser', { bars: event.bars })
  return event.kind
}
