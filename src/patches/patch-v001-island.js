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
      { id: 'shore', name: 'Берег', bars: [0, 16] },
      { id: 'trail', name: 'Тропа', bars: [16, 32] },
      { id: 'jungle', name: 'Джунгли', bars: [32, 64] },
      { id: 'fire', name: 'Костёр', bars: [64, 96] },
      { id: 'ebb', name: 'Отлив', bars: [96, 112] },
      { id: 'ocean', name: 'Океан', bars: [112, 128] }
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
      period: 1.5,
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
    { from: 'surf', to: 'ocean.cutoff', amount: 0.3 }
  ],

  // Голоса, микшер и правила conductor — следующие этапы
  voices: {},
  mix: {},
  conductor: {},
  participation: {}
}
