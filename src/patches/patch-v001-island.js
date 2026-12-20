// patch-v001-island
// Туса на тропическом острове: берег, тропа, джунгли, костёр, отлив, океан.
//
// Это партитура сущности. Всё, что делает её узнаваемой, задаётся здесь:
// темп, лад, фазы, модуляторы, связи. Код движка только исполняет патч.
// Концепция: docs/concept.md
//
// Время — в тактах (bars). 1 = такт, 1/4 = доля, 1/16 = шестнадцатая.
// Модуляторы выдают 0…1. Связь (route) прибавляет к цели
//   mode 'bi'  (по умолчанию): amount × (значение × 2 − 1), то есть ±amount
//   mode 'uni':                amount × значение, то есть 0…amount
// Цели вида 'голос.параметр'. Пока голоса не созданы, цели виртуальные:
// значения считаются и видны в отладке, но звука не меняют.

export default {
  meta: {
    id: 'v001',
    name: 'island',
    title: 'Island',
    bpm: 145,
    root: 'C',
    scale: 'islandMinor',
    seed: 20261221
  },

  engine: {
    controlRate: '64n'
  },

  // Форма: цикл «Дыхания» и его фазы
  structure: {
    cycleBars: 128,
    phraseBars: 16,
    phases: [
      // groove — какой грув звучит в фазе (см. grooves ниже)
      { id: 'shore', name: 'Берег', bars: [0, 16], groove: 'A' },
      { id: 'trail', name: 'Тропа', bars: [16, 32], groove: 'A' },
      { id: 'jungle', name: 'Джунгли', bars: [32, 64], groove: 'A' },
      { id: 'fire', name: 'Костёр', bars: [64, 96], groove: 'B' },
      { id: 'ebb', name: 'Отлив', bars: [96, 112], groove: 'A' },
      { id: 'ocean', name: 'Океан', bars: [112, 128], groove: 'B' }
    ]
  },

  modulators: [
    {
      id: 'breath',
      name: 'Дыхание',
      label: 'энергия цикла',
      type: 'lfo',
      shape: 'sine',
      period: 128,
      // Пик в середине «Костра» (80-й такт), старт почти с минимума
      phase: -0.125
    },
    {
      id: 'tide',
      name: 'Прилив',
      label: 'acid · срез и резонанс',
      type: 'lfo',
      shape: 'triangle',
      period: 34
    },
    {
      id: 'wave',
      name: 'Волна',
      label: 'арпеджио · фильтр, задержка',
      type: 'lfo',
      shape: 'sine',
      period: 13
    },
    {
      id: 'drift',
      name: 'Дрейф',
      label: 'пэд, реверб, цикады',
      type: 'smoothRandom',
      period: 21
    },
    {
      id: 'pendulum',
      name: 'Маятник',
      label: 'панорама',
      type: 'lfo',
      shape: 'sine',
      period: 3
    },
    {
      id: 'tremor',
      name: 'Дрожь',
      label: 'acid · покачивание',
      type: 'lfo',
      shape: 'sine',
      period: 3 / 16
    },
    {
      id: 'surf',
      name: 'Прибой',
      label: 'океан · волны',
      type: 'lfo',
      shape: 'sine',
      // Волна ~6.6 с: дыхание океана, медленнее грува
      period: 4,
      depth: 0.7
    },
    {
      id: 'cicada',
      name: 'Цикады',
      label: 'AM насекомых',
      type: 'audioLfo',
      hz: [40, 80],
      rate: 0.5
    },
    {
      id: 'shHarmony',
      name: 'S&H Гармония',
      label: 'вариант прогрессии',
      type: 'sampleHold',
      sources: ['wave', 'drift'],
      interval: 16
    },
    {
      id: 'shPattern',
      name: 'S&H Узор',
      label: 'рисунок арпеджио',
      type: 'sampleHold',
      sources: ['tide'],
      interval: 4
    },
    {
      id: 'turingBass',
      name: 'Turing Бас',
      label: 'мутации баса',
      type: 'turing',
      length: 16,
      stepsPerBar: 16,
      chance: 0.02
    },
    {
      id: 'euclidWood',
      name: 'Euclid Дерево',
      label: 'деревянная перкуссия',
      type: 'euclid',
      steps: 16,
      stepsPerBar: 16,
      pulses: 0.25,
      rotate: 2
    },
    {
      id: 'birds',
      name: 'Птицы',
      label: 'когда и чем поют',
      type: 'dice',
      stepsPerBar: 8,
      chance: 0.08
    }
  ],

  routes: [
    // Метамодуляция: модуляторы управляют друг другом
    { from: 'drift', to: 'surf.depth', amount: 0.3 },
    { from: 'drift', to: 'cicada.rate', amount: 0.4 },
    { from: 'breath', to: 'turingBass.chance', amount: 0.08, mode: 'uni' },
    { from: 'tide', to: 'euclidWood.pulses', amount: 0.15 },
    { from: 'wave', to: 'birds.chance', amount: 0.06 },

    // Тембры (голоса появятся на следующих этапах)
    { from: 'tide', to: 'acid.cutoff', amount: 0.35 },
    { from: 'tide', to: 'acid.resonance', amount: 0.2 },
    { from: 'tremor', to: 'acid.cutoff', amount: 0.05 },
    { from: 'pendulum', to: 'acid.pan', amount: 0.3 },
    { from: 'pendulum', to: 'hats.pan', amount: -0.25 },
    { from: 'wave', to: 'arp.cutoff', amount: 0.3 },
    { from: 'wave', to: 'send.delay', amount: 0.2 },
    { from: 'drift', to: 'pad.detune', amount: 0.3 },
    { from: 'drift', to: 'pad.width', amount: 0.25 },
    { from: 'drift', to: 'send.reverbSize', amount: 0.2 },
    { from: 'surf', to: 'ocean.level', amount: 0.4 },
    { from: 'surf', to: 'ocean.cutoff', amount: 0.3 },

    // Природа
    // Цикады стрекочут со скоростью модулятора cicada (40–80 Гц, как у голоса)
    { from: 'cicada', to: 'cicadas.rate', amount: 1, mode: 'uni' },
    // Ночные насекомые громче, когда энергия цикла низкая
    { from: 'breath', to: 'cicadas.level', amount: -0.25 },
    { from: 'drift', to: 'cicadas.tone', amount: 0.2 },
    { from: 'pendulum', to: 'wood.pan', amount: 0.3 }
  ],

  // Триггеры: событие модулятора запускает голос.
  // note — значение source, квантованное в лад патча в диапазоне [low, high]
  triggers: [
    // Птицы поют, когда выпадает кубик; нота — тоже с кубика
    { from: 'birds', to: 'birds', velocity: 0.8, note: { source: 'birds', low: 'C6', high: 'G7' } },
    // Ритм дерева — евклидов, мелодия — медленно мутирующий Turing-регистр
    { from: 'euclidWood', to: 'wood', velocity: 0.9, note: { source: 'turingBass', low: 'C3', high: 'G4' } }
  ],

  // Голоса. params — авторские значения в реальных единицах (Гц, с, доли).
  // channel — куда голос идёт в микшере и с какой громкостью (дБ).
  voices: {
    kick: {
      name: 'Бочка',
      type: 'kick',
      channel: { bus: 'drums', volume: -4 },
      params: { pitch: 69, punch: 2.6, pitchDecay: 0.035, decay: 0.16, click: 0.35, drive: 1.2 }
    },
    bass: {
      name: 'Бас',
      type: 'bass',
      channel: { bus: 'bass', volume: -7 },
      params: { cutoff: 220, resonance: 3, envAmount: 1400, envDecay: 0.07, gate: 0.6, sub: 0.55 }
    },
    hats: {
      name: 'Хэты',
      type: 'hats',
      channel: { bus: 'drums', volume: -20 },
      params: { tone: 8000, closedDecay: 0.035, openDecay: 0.22, closedLevel: 0.45, openLevel: 0.8 }
    },
    tick: {
      name: 'Щелчок',
      type: 'tick',
      channel: { bus: 'drums', volume: -26 },
      params: { tone: 2200, decay: 0.018, body: 0.3 }
    },
    clap: {
      name: 'Клэп',
      type: 'clap',
      channel: { bus: 'drums', volume: -19 },
      params: { tone: 1300, decay: 0.14 }
    },

    // Природа
    ocean: {
      name: 'Океан',
      type: 'ocean',
      channel: { bus: 'nature', volume: -12 },
      params: { level: 0.5, cutoff: 800, foam: 5000 }
    },
    cicadas: {
      name: 'Цикады',
      type: 'cicadas',
      channel: { bus: 'nature', volume: -8 },
      // rate = 40: вся скорость приходит из модулятора cicada
      params: { level: 0.5, rate: 40, tone: 6000 }
    },
    birds: {
      name: 'Птицы',
      type: 'birds',
      channel: { bus: 'nature', volume: -18 },
      params: { glide: 1.35, decay: 0.07, spacing: 0.075, brightness: 0.8, chirps: 4, spread: 0.8 }
    },
    wood: {
      name: 'Дерево',
      type: 'wood',
      channel: { bus: 'drums', volume: -17 },
      params: { decay: 0.16, hardness: 1.6, pitchDrop: 0.08, pan: -0.2 }
    }
  },

  // Грувы: дорожка гармонии + паттерны голосов (шаг — шестнадцатая).
  // X акцент · x обычный · o тихий · . пауза
  grooves: {
    // Грув A: бас стоит на C, в конце 4-тактовой фразы сбивка B1 G1 G1
    A: {
      harmony: { chords: ['C2'], barsPerChord: 1 },
      patterns: {
        kick: 'X... X... X... X...',
        bass: {
          steps: '.xxx .xxx .xxx .xxx'.repeat(4),
          notes: { 61: -1, 62: -5, 63: -5 }
        },
        'hats.closed': 'oxox oxox oxox oxox',
        'hats.open': '..x. ..x. ..x. ..x.',
        tick: '...o ...o ...o ...o',
        clap: '.... x... .... x...'
      }
    },
    // Грув B: рифф Ab–Bb–C–Eb, по аккорду на такт
    B: {
      harmony: { chords: ['G#1', 'A#1', 'C2', 'D#2'], barsPerChord: 1 },
      patterns: {
        kick: 'X... X... X... X...',
        bass: '.xxx .xxx .xxx .xxx',
        'hats.closed': 'oxox oxox oxox oxox',
        'hats.open': '..x. ..x. ..x. ..x.',
        tick: '...o ...o ...o ...o',
        clap: '.... x... .... x...'
      }
    }
  },

  mix: {
    buses: {
      drums: { volume: 0 },
      bass: { volume: 0 },
      music: { volume: 0 },
      nature: { volume: 0 }
    },
    master: {
      volume: 4,
      compressor: { threshold: -14, ratio: 2.5, attack: 0.01, release: 0.15 },
      limiter: -1
    }
  },

  // Правила conductor — этап 5, участие зрителя — этап 6
  conductor: {},
  participation: {}
}
