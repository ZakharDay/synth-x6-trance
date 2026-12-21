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
// Цели вида 'голос.параметр' (или 'модулятор.параметр', 'возврат.параметр').

import { definePatch } from '../schema/patch.ts'

export default definePatch({
  // Версия формата патча: старые форматы переводит src/schema/migrate.ts
  format: 2,

  meta: {
    id: 'v001',
    name: 'island',
    title: 'Island',
    bpm: 145,
    root: 'C',
    // Лад для квантайзера (птицы, дерево): минор с красками Db и E
    scale: 'islandMinor',
    // Лад для ступеней мелодий, аккордов и арпеджио
    harmonyScale: 'minor',
    seed: 20261221
  },

  engine: {
    controlRate: '64n'
  },

  // Форма: цикл энергии (breath) и его фазы
  structure: {
    cycleBars: 128,
    phraseBars: 16,
    phases: [
      // groove — какой грув звучит в фазе (см. grooves ниже)
      { id: 'shore', name: 'Интро', bars: [0, 16], groove: 'A' },
      { id: 'trail', name: 'Подъём', bars: [16, 32], groove: 'A' },
      { id: 'jungle', name: 'Тема', bars: [32, 64], groove: 'A' },
      { id: 'fire', name: 'Пик', bars: [64, 96], groove: 'B' },
      { id: 'ebb', name: 'Спад', bars: [96, 112], groove: 'A' },
      { id: 'ocean', name: 'Брейк', bars: [112, 128], groove: 'B' }
    ]
  },

  modulators: [
    {
      id: 'breath',
      name: 'Цикл энергии',
      label: 'энергия цикла',
      type: 'lfo',
      shape: 'sine',
      period: 128,
      // Пик в середине «Пика» (80-й такт), старт почти с минимума
      phase: -0.125
    },
    {
      id: 'tide',
      name: 'LFO 34 такта',
      label: 'acid · срез и резонанс',
      type: 'lfo',
      shape: 'triangle',
      period: 34
    },
    {
      id: 'wave',
      name: 'LFO 13 тактов',
      label: 'арпеджио · фильтр, задержка',
      type: 'lfo',
      shape: 'sine',
      period: 13
    },
    {
      id: 'drift',
      name: 'Плавный рандом',
      label: 'пэд, реверб, цикады',
      type: 'smoothRandom',
      period: 21
    },
    {
      id: 'pendulum',
      name: 'LFO 3 такта',
      label: 'панорама',
      type: 'lfo',
      shape: 'sine',
      period: 3
    },
    {
      id: 'tremor',
      name: 'LFO 3/16',
      label: 'acid · покачивание',
      type: 'lfo',
      shape: 'sine',
      period: 3 / 16
    },
    {
      id: 'surf',
      name: 'LFO 4 такта',
      label: 'океан · волны',
      type: 'lfo',
      shape: 'sine',
      // Волна ~6.6 с: дыхание океана, медленнее грува
      period: 4,
      depth: 0.7
    },
    {
      id: 'cicada',
      name: 'Аудио-LFO',
      label: 'AM насекомых',
      type: 'audioLfo',
      hz: [40, 80],
      rate: 0.5
    },
    {
      id: 'shHarmony',
      name: 'S&H 16 тактов',
      label: 'прогрессия',
      type: 'sampleHold',
      sources: ['wave', 'drift'],
      interval: 16
    },
    {
      id: 'shPattern',
      name: 'S&H 4 такта',
      label: 'acid · арпеджио',
      type: 'sampleHold',
      sources: ['tide'],
      interval: 4
    },
    {
      id: 'turingWood',
      name: 'Turing-петля',
      label: 'ноты дерева',
      type: 'turing',
      length: 16,
      stepsPerBar: 16,
      chance: 0.02
    },
    {
      id: 'euclidWood',
      name: 'Евклидов ритм',
      label: 'деревянная перкуссия',
      type: 'euclid',
      steps: 16,
      stepsPerBar: 16,
      pulses: 0.25,
      rotate: 2
    },
    {
      id: 'birdDice',
      name: 'Кубик 1/8',
      label: 'когда и чем поют птицы',
      type: 'dice',
      stepsPerBar: 8,
      chance: 0.08
    }
  ],

  routes: [
    // Метамодуляция: модуляторы управляют друг другом
    { from: 'drift', to: 'surf.depth', amount: 0.3 },
    { from: 'drift', to: 'cicada.rate', amount: 0.4 },
    { from: 'breath', to: 'turingWood.chance', amount: 0.08, mode: 'uni' },
    { from: 'tide', to: 'euclidWood.pulses', amount: 0.15 },
    { from: 'wave', to: 'birdDice.chance', amount: 0.06 },

    // Тембры голосов
    { from: 'tide', to: 'acid.cutoff', amount: 0.35 },
    { from: 'tide', to: 'acid.resonance', amount: 0.2 },
    { from: 'tremor', to: 'acid.cutoff', amount: 0.05 },
    { from: 'pendulum', to: 'acid.pan', amount: 0.3 },
    { from: 'pendulum', to: 'hats.pan', amount: -0.25 },
    { from: 'wave', to: 'arp.cutoff', amount: 0.3 },
    { from: 'wave', to: 'delay.level', amount: 0.2 },
    { from: 'drift', to: 'pad.detune', amount: 0.3 },
    { from: 'drift', to: 'pad.width', amount: 0.25 },
    { from: 'drift', to: 'reverb.roomSize', amount: 0.2 },
    // Лид: в Пике (высокая энергия) фильтр раскрыт, в Брейке закрыт;
    // LFO 13 тактов медленно гуляет срезом, Плавный рандом меняет перегруз
    { from: 'breath', to: 'lead.cutoff', amount: 0.25 },
    { from: 'wave', to: 'lead.cutoff', amount: 0.1 },
    { from: 'drift', to: 'lead.drive', amount: 0.15 },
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
    { from: 'birdDice', to: 'birds', velocity: 0.8, note: { source: 'birdDice', low: 'C6', high: 'G7' } },
    // Ритм дерева — евклидов, мелодия — медленно мутирующий Turing-регистр
    { from: 'euclidWood', to: 'wood', velocity: 0.9, note: { source: 'turingWood', low: 'C3', high: 'G4' } },
    // Зип отмечает начало каждой 16-тактовой фразы (когда S&H 16 тактов берёт новое значение)
    { from: 'shHarmony', to: 'zap', velocity: 0.7 }
  ],

  // Голоса. params — авторские значения в реальных единицах (Гц, с, доли).
  // channel — куда голос идёт в микшере и с какой громкостью (дБ).
  voices: {
    kick: {
      name: 'Бочка',
      type: 'kick',
      channel: { bus: 'drums', volume: -4 },
      params: { pitch: 65.4, punch: 2.6, pitchDecay: 0.035, decay: 0.16, click: 0.35, drive: 1.2 }
    },
    bass: {
      name: 'Бас',
      type: 'bass',
      channel: { bus: 'bass', volume: -8 },
      // Глубокий и мягкий: низкий срез без резонанса, слабая огибающая,
      // больше саба, тише пилы, мягкая атака. Длина ноты прежняя
      params: {
        cutoff: 150,
        resonance: 1,
        envAmount: 500,
        envDecay: 0.07,
        gate: 0.6,
        sub: 0.85,
        saw: 0.32,
        detune: 4,
        attack: 0.005
      }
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
      channel: { bus: 'drums', volume: -19, sends: { reverb: -20 } },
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
      channel: { bus: 'nature', volume: -18, sends: { delay: -14, reverb: -10 } },
      params: { glide: 1.35, decay: 0.07, spacing: 0.075, brightness: 0.8, chirps: 4, spread: 0.8 }
    },
    wood: {
      name: 'Дерево',
      type: 'wood',
      channel: { bus: 'drums', volume: -17, sends: { delay: -20 } },
      params: { decay: 0.16, hardness: 1.6, pitchDrop: 0.08, pan: -0.2 }
    },

    // Мелодика (шина music приседает от бочки — sidechain)
    acid: {
      name: 'Acid',
      type: 'acid',
      channel: { bus: 'music', volume: -14, sends: { delay: -18 } },
      params: { cutoff: 500, resonance: 9, envAmount: 2200, envDecay: 0.16, accent: 0.6, glide: 0.06, gate: 0.55, drive: 0.3 }
    },
    arp: {
      name: 'Арпеджио',
      type: 'arp',
      channel: { bus: 'music', volume: -14, sends: { delay: -8, reverb: -16 } },
      params: { cutoff: 1500, resonance: 3, envAmount: 2500, decay: 0.12 }
    },
    // Лид: goa-лид — пилы и квадрат через резонансный фильтр и лёгкий
    // перегруз, глайды между нотами. Срез ведёт энергия цикла
    lead: {
      name: 'Лид',
      type: 'lead',
      channel: { bus: 'music', volume: -11, sends: { delay: -8, reverb: -12 } },
      params: {
        cutoff: 1000,
        resonance: 5,
        envAmount: 2200,
        envDecay: 0.32,
        drive: 0.18,
        edge: 0.05,
        glide: 0.07,
        vibrato: 12,
        attack: 0.015,
        release: 0.2
      }
    },
    pad: {
      name: 'Пэд',
      type: 'pad',
      channel: { bus: 'music', volume: -8, sends: { reverb: -10 } },
      params: { cutoff: 1400, lowCut: 250, detune: 30, width: 0.6, attack: 0.8, release: 2.5 }
    },

    // Эффекты. manual — можно запустить кнопкой в отладке
    riser: {
      name: 'Нарастание',
      type: 'riser',
      manual: { bars: 4 },
      channel: { bus: 'fx', volume: -14, sends: { reverb: -10 } },
      params: { bars: 4, from: 300, to: 9000 }
    },
    snare: {
      name: 'Малый',
      type: 'snare',
      manual: true,
      channel: { bus: 'fx', volume: -15, sends: { reverb: -16 } },
      params: { tone: 190, snappy: 0.7, decay: 0.11 }
    },
    zap: {
      name: 'Зип',
      type: 'zap',
      manual: true,
      channel: { bus: 'fx', volume: -16, sends: { delay: -10, reverb: -14 } },
      params: { from: 4200, to: 70, length: 0.16, growl: 1.2 }
    }
  },

  // Грувы: дорожка гармонии + паттерны голосов (шаг — шестнадцатая).
  // X акцент · x обычный · o тихий · . пауза
  grooves: {
    // Грув A: бас на C. В «Подъёме» реже и проще, в «Теме» и «Спаде» —
    // катящийся, с движением внутри такта и спуском в тонику в конце фразы
    A: {
      harmony: { chords: ['C2'], barsPerChord: 1 },
      patterns: {
        // Acid: три варианта, каждые 4 такта выбирает S&H 4 такта (shPattern).
        // Ступени от корня аккорда: 0 корень, 2 терция, 7 октава, 1b — Db
        acid: {
          variants: [
            '0 0 7 0   . 0 1b~ 0   0 . 7^ 0   2 0 1b 0',
            '0 . 0 7^  0 . 2 0     . 0 4~ 2   0 . 7 0',
            '0 7 0 0   1b^ 0 7 0   0 7 0 2~   3 0 7^ 0'
          ],
          select: 'shPattern',
          octave: 3
        },
        pad: { chord: [0, 2, 4], steps: 'x' + '-'.repeat(63), octave: 3, velocity: 0.45 },
        kick: 'X... X... X... X...',
        // Бас по фазам. pitches — сдвиг от корня в полутонах на каждый шаг:
        // 12 — октава вверх, 7 — квинта, 3 — Eb, 1 — фригийская Db
        bass: {
          phases: {
            // Подъём: две ноты на долю, в конце такта — октава вверх;
            // в конце фразы бас сходит F–Eb в тонику
            trail: {
              steps: '..xx ..xx ..xx ..xx'.repeat(4),
              pitches: [
                '. . 0 0   . . 0 0   . . 0 0   . . 0 12',
                '. . 0 0   . . 0 0   . . 0 0   . . 0 12',
                '. . 0 0   . . 0 0   . . 0 0   . . 0 12',
                '. . 0 0   . . 0 0   . . 0 0   . . 5 3'
              ].join(' ')
            }
          },
          // Тема и Спад: катящийся K-b-b-b, октавы и соседние ноты
          default: {
            steps: '.xxx .xxx .xxx .xxx'.repeat(4),
            pitches: [
              '. 0 0 12   . 0 0 0   . 0 1 0   . 0 12 0',
              '. 0 0 12   . 0 0 0   . 0 1 0   . 0 12 0',
              '. 0 0 12   . 0 0 0   . 0 3 0   . 0 12 0',
              '. 0 0 12   . 0 0 0   . 0 1 0   . 7 5 3'
            ].join(' ')
          }
        },
        'hats.closed': 'oxox oxox oxox oxox',
        'hats.open': '..x. ..x. ..x. ..x.',
        tick: '...o ...o ...o ...o',
        clap: '.... x... .... x...'
      }
    },
    // Грув B: по аккорду на такт, три прогрессии на выбор
    B: {
      // Вариант на каждую 16-тактовую фразу выбирает S&H 16 тактов (shHarmony):
      // Cm–Fm–Ab–Gm · Cm–Fm–Eb–Bb · Cm–Bb–Ab–Gm
      harmony: {
        variants: [
          ['C2', 'F1', 'G#1', 'G1'],
          ['C2', 'F1', 'D#2', 'A#1'],
          ['C2', 'A#1', 'G#1', 'G1']
        ],
        select: 'shHarmony',
        barsPerChord: 1
      },
      patterns: {
        // Лид: тема «Повтор» и её развитие. Варианты идут в порядке cycle —
        // от начала фазы, круг 16 тактов:
        //   A (4 такта) → вариант 4 (8 тактов: вариант 2 и его продолжение) → A′↕↕
        // Вариант 2 (A′) сам в круг не входит — он звучит первыми четырьмя
        // тактами варианта 4; в отладке его можно зафиксировать отдельно.
        // В отладке (клавиша D) любой вариант можно зафиксировать.
        // Ступени от тоники C5: 5 Ab5, 6 Bb5, 7 C6, 8 D6, 9 Eb6
        lead: {
          variants: [
            // 1. A — основа: C6 (половинная), Bb5, C6
            [
              '7 - - - - - - -   6 - - - 7 - - -',
              '7 - - - - - - -   6 - - - 7 - - -',
              '7 - - - - - - -   6 - - - 7 - - -',
              '7 - - - - - - -   6 - - - 7 - - .'
            ].join(' '),
            // 2. A′ — фраза 1: «ту, ту ти, ту ти … ту та» —
            //    пары C6–Bb5, в конце пара меняется на Bb5–Ab5
            [
              '7 - - - - - 6 -   7 - - - 6 - 7 -',
              '7 - - - - - 6 -   7 - - - 6 - 7 -',
              '7 - - - - - 6 -   7 - - - 6 - 7 -',
              '7 - - - - - 6 -   5 - - - 6 - - .'
            ].join(' '),
            // 3. A′↕↕ — после нижней ноты подъём то к D6, то к Eb6
            [
              '7 - - - - - 6 -   8 - - - 6 - 7 -',
              '7 - - - - - 6 -   9 - - - 6 - 7 -',
              '7 - - - - - 6 -   8 - - - 6 - 7 -',
              '7 - - - - - 6 -   9 - - - 8 - - .'
            ].join(' '),
            // 4. Восемь тактов. Такты 1–4 — вариант 2 без изменений.
            //    Такты 5 и 8 начинаются с ухода вверх и обратно: C6 → D6 → C6,
            //    дальше пары C6–Bb5; такты 6–7 — как такты 1–3
            [
              '7 - - - - - 6 -   7 - - - 6 - 7 -',
              '7 - - - - - 6 -   7 - - - 6 - 7 -',
              '7 - - - - - 6 -   7 - - - 6 - 7 -',
              '7 - - - - - 6 -   5 - - - 6 - - .',
              '7 - - - - - 8 -   7 - - - 6 - 7 -',
              '7 - - - - - 6 -   7 - - - 6 - 7 -',
              '7 - - - - - 6 -   7 - - - 6 - 7 -',
              '7 - - - - - 8 -   7 - - - 6 - 7 -'
            ].join(' ')
          ],
          // Подписи вариантов в секвенсоре на стене
          labels: ['A', 'A′', 'A′↕↕', 'A′ + уход вверх'],
          // A (4 такта), вариант 4 (8 тактов), A′↕↕ (4 такта) — круг 16 тактов
          cycle: [0, 3, 2],
          // По умолчанию звучит вариант 4 (как выбор в отладке); «по порядку»
          // в отладке возвращает круг cycle
          defaultVariant: 3,
          octave: 5,
          transpose: false
        },
        // Арпеджио по нотам аккорда, режим выбирает S&H 4 такта (shPattern)
        arp: {
          arp: {
            steps: 'Xxxx Xxxx Xxxx Xxxx',
            degrees: [0, 2, 4, 6],
            octave: 4,
            octaves: 2,
            modes: ['up', 'updown', 'converge', 'down'],
            select: 'shPattern'
          }
        },
        pad: { chord: [0, 2, 4], steps: 'x' + '-'.repeat(15), octave: 3, velocity: 0.45 },
        kick: 'X... X... X... X...',
        // Пик: сплошные шестнадцатые по корням аккордов — бас звучит и на
        // сильную долю вместе с бочкой, смена аккорда слышна сразу.
        // Октава и квинта дают движение внутри такта
        bass: {
          steps: 'xxxx xxxx xxxx xxxx',
          pitches: '0 0 0 12   0 0 0 0   0 0 7 0   0 0 12 0'
        },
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
      nature: { volume: 0 },
      fx: { volume: 0 }
    },
    // Возвраты эффектов: голоса отправляют в них сигнал (channel.sends).
    // chain — звенья эффектов по порядку (src/types/effects), knobs — ручки
    // на плитке. Модуляция — по имени возврата: delay.level, reverb.roomSize
    returns: {
      // Задержка 3/16 (пунктирная восьмая): срез низов → пинг-понг → срез верхов
      delay: {
        volume: -2,
        chain: [
          { type: 'filter', id: 'hp', mode: 'highpass', frequency: 300 },
          { type: 'pingPongDelay', time: '8n.', feedback: 0.38 },
          { type: 'filter', id: 'lp', mode: 'lowpass', frequency: 3500 }
        ],
        knobs: ['feedback', 'lpFrequency']
      },
      // Реверб: срез низов, чтобы не мутил бас → Freeverb
      reverb: {
        volume: -8,
        chain: [
          { type: 'filter', mode: 'highpass', frequency: 250 },
          { type: 'freeverb', roomSize: 0.82, dampening: 3000 }
        ],
        knobs: ['roomSize', 'dampening']
      }
    },
    // Музыкальная шина приседает от каждой бочки — мягко и коротко,
    // чтобы не было «качелей» в низах
    sidechain: { source: 'kick', buses: ['music'], depth: 0.35, release: 0.14 },
    master: {
      // Запас до 0 dBFS: компрессор почти не работает, пики ловит лимитер
      volume: -2,
      chain: [
        // Мягкая «склейка»: высокий порог, малое отношение и медленная атака,
        // чтобы компрессор не приседал весь микс (и бас) на каждой бочке
        { type: 'compressor', threshold: -6, ratio: 1.6, attack: 0.04, release: 0.35, knee: 10 },
        { type: 'limiter', threshold: -1 }
      ]
    }
  },

  // Форма. Слои — голоса или дорожки ('hats.closed'); 'hats' — все дорожки.
  // levels — сдвиг громкости голоса в фазе, дБ. Постоянные голоса (океан,
  // цикады) без своего слоя уходят в тишину. fade — длина перехода, такты.
  conductor: {
    // Тишина постоянных голосов (океан, цикады) вне их секции, дБ
    silence: -70,
    // Форма дроби малого: ход 0…1 от начала к концу. every — шаг ударов в
    // шестнадцатых (4 — четверти, 2 — восьмые, 1 — шестнадцатые), с doubleFrom —
    // тридцать вторые, громкость растёт от velocity[0] к velocity[1]
    roll: {
      divisions: [
        { from: 0, every: 4 },
        { from: 0.5, every: 2 },
        { from: 0.75, every: 1 }
      ],
      doubleFrom: 0.875,
      velocity: [0.25, 0.95]
    },
    energy: {
      source: 'breath',
      // Зазор порога: слой не мигает, когда энергия у самой границы
      hysteresis: 0.03,
      // Слой звучит, только если энергия цикла выше / ниже порога
      gates: {
        'hats.closed': { above: 0.3 },
        clap: { above: 0.45 },
        arp: { above: 0.75 }
      }
    },

    phases: {
      // Интро: ночь, прибой, насекомые, тёплый аккорд. Сущность проявляется из тишины
      shore: {
        layers: ['ocean', 'cicadas', 'birds', 'pad'],
        levels: { ocean: 2 },
        introFade: 8,
        fade: 4
      },
      // Подъём: в джунглях появляется пульс
      trail: {
        layers: ['kick', 'bass', 'hats.open', 'tick', 'wood', 'birds', 'ocean', 'cicadas', 'zap'],
        levels: { ocean: -6, cicadas: -4 },
        fade: 2
      },
      // Тема: грув A, acid, деревянная перкуссия
      jungle: {
        layers: ['kick', 'bass', 'hats', 'tick', 'clap', 'acid', 'wood', 'birds', 'ocean', 'cicadas', 'zap'],
        levels: { ocean: -10, cicadas: -6 },
        fade: 2
      },
      // Пик: грув B, хук, арпеджио, полная энергия
      fire: {
        layers: ['kick', 'bass', 'hats', 'tick', 'clap', 'lead', 'arp', 'pad', 'birds', 'ocean', 'zap'],
        levels: { ocean: -16, pad: -4, birds: -4 },
        fade: 2
      },
      // Спад: верхи уходят, остаются бочка, бас и acid
      ebb: {
        layers: ['kick', 'bass', 'hats.open', 'tick', 'acid', 'wood', 'ocean', 'cicadas', 'zap'],
        levels: { ocean: -6, cicadas: -6 },
        fade: 2
      },
      // Брейк: без бочки — волны, аккорды, хук над ними
      ocean: {
        layers: ['ocean', 'cicadas', 'birds', 'pad', 'lead'],
        levels: { ocean: 3, lead: -3 },
        fade: 2
      }
    },

    // Нарастания (в тактах цикла): шумовой подъём, дробь малого,
    // в конце можно заглушить слои, чтобы дроп ударил сильнее
    builds: [
      // Конец «Интро» → бочка входит на «Подъёме»
      { bars: [8, 16], riser: 8, roll: { voice: 'snare', bars: 4 } },
      // Конец «Темы» → «Пик»
      { bars: [60, 64], riser: 4, roll: { voice: 'snare', bars: 2 }, mute: { beats: 2, layers: ['kick', 'bass'] } }
    ],

    // Сбивка в конце каждой 16-тактовой фразы (длиннее — каждые 32 такта)
    fills: {
      every: 16,
      beats: 1,
      bigEvery: 32,
      bigBeats: 2,
      voice: 'snare',
      // Сбивка начинается уже плотной: с этого места хода дроби
      start: 0.6,
      mute: ['kick', 'hats.open'],
      skip: ['shore', 'ocean']
    }
  },

  // Участие зрителя: вмешаться можно, переписать высказывание — нет.
  // controls — какие параметры можно тянуть и в каких пределах (доли 0…1),
  // returnBars — за сколько тактов после касания всё вернётся к замыслу.
  // events — какие голоса можно запустить касанием и как часто (cooldown, такты).
  // Темп, лад, фазы, бочка и цикл энергии (breath) неприкосновенны.
  participation: {
    controls: {
      'tide.depth': { range: [-0.7, 0], returnBars: 8 },
      'wave.depth': { range: [-0.7, 0], returnBars: 8 },
      'drift.depth': { range: [-0.7, 0], returnBars: 8 },
      'pendulum.depth': { range: [-1, 0], returnBars: 8 },
      'tremor.depth': { range: [-1, 0], returnBars: 4 },
      'surf.depth': { range: [-0.4, 0.3], returnBars: 8 },
      'cicada.rate': { range: [-0.4, 0.4], returnBars: 8 },
      'turingWood.chance': { range: [-0.02, 0.35], returnBars: 16 },
      'euclidWood.pulses': { range: [-0.15, 0.3], returnBars: 8 },
      'birdDice.chance': { range: [-0.08, 0.3], returnBars: 8 },
      'bass.cutoff': { range: [-0.1, 0.15], returnBars: 4 },
      'acid.cutoff': { range: [-0.2, 0.25], returnBars: 4 },
      'arp.cutoff': { range: [-0.25, 0.25], returnBars: 4 },
      'lead.cutoff': { range: [-0.25, 0.2], returnBars: 4 },
      'pad.cutoff': { range: [-0.25, 0.25], returnBars: 8 },
      'ocean.level': { range: [-0.3, 0.3], returnBars: 8 },
      'cicadas.level': { range: [-0.3, 0.3], returnBars: 8 }
    },
    events: {
      birds: { cooldown: 1, note: { low: 'C6', high: 'G7' } },
      wood: { cooldown: 0.5, note: { low: 'C3', high: 'G4' } },
      zap: { cooldown: 4 }
    }
  },

  // Патч на стене: плитки на сетке [колонка, ряд, ширина, высота].
  // Поток сигнала слева направо: модуляторы → логика → голоса → микшер.
  layout: {
    // Модули стоят рядами по назначению, сигнал идёт сверху вниз:
    // дирижёр → модуляторы → генераторы событий → ритм → мелодия → природа и
    // эффекты → каналы голосов → шины и посылы → выход.
    // Входы у плиток сверху, выходы снизу. Неполные ряды центрируются.
    cols: 8,
    rows: 9,
    cell: [104, 116],
    gap: 3,
    // Отступ между рядами: в нём подпись ряда и место для кабелей
    rowGap: 30,
    rowLabels: ['энергия · дирижёр', 'модуляторы', 'генераторы', 'ритм', 'мелодия', 'природа · эффекты', 'каналы', 'шины · возвраты', 'выход'],
    modulators: {
      // Цикл энергии — в одном ряду с дирижёром: он его вход
      breath: [0, 0, 1, 1],
      tide: [1, 1, 1, 1],
      wave: [2, 1, 1, 1],
      drift: [3, 1, 1, 1],
      pendulum: [4, 1, 1, 1],
      tremor: [5, 1, 1, 1],
      surf: [6, 1, 1, 1],
      cicada: [7, 1, 1, 1],
      shHarmony: [0, 2, 1, 1],
      shPattern: [1, 2, 1, 1],
      turingWood: [2, 2, 1, 1],
      euclidWood: [3, 2, 1, 1],
      birdDice: [4, 2, 1, 1]
    },
    voices: {
      kick: [0, 3, 1, 1],
      bass: [1, 3, 1, 1],
      hats: [2, 3, 1, 1],
      tick: [3, 3, 1, 1],
      clap: [4, 3, 1, 1],
      snare: [5, 3, 1, 1],
      wood: [6, 3, 1, 1],
      zap: [7, 3, 1, 1],
      acid: [0, 4, 1, 1],
      lead: [1, 4, 1, 1],
      arp: [2, 4, 1, 1],
      pad: [3, 4, 1, 1],
      ocean: [0, 5, 1, 1],
      cicadas: [1, 5, 1, 1],
      birds: [2, 5, 1, 1],
      riser: [3, 5, 1, 1]
    },
    // Голоса с секвенсором (у них есть паттерн в грувах): клик по плитке
    // раскрывает секвенсор над её рядом на всю ширину стены, повторный
    // клик закрывает; открыт только один. У малого паттерна нет — у него
    // панель правила дирижёра: карта цикла и развёртка дроби
    sequencers: ['kick', 'bass', 'hats', 'tick', 'clap', 'snare', 'acid', 'lead', 'arp', 'pad'],
    sequencerHeight: 150,
    // Карта дирижёра (клик по его плитке) — выше: строка на каждый слой
    conductorMapHeight: 280,
    // Ряд каналов: полоса на каждый голос, по шинам в порядке mix.buses
    channels: { row: 6 },
    buses: {
      drums: [0, 7, 1, 1],
      bass: [1, 7, 1, 1],
      music: [2, 7, 1, 1],
      nature: [3, 7, 1, 1],
      fx: [4, 7, 1, 1]
    },
    system: {
      // Дирижёр: секции, энергия, нарастания и сбивки — на всю ширину сверху
      conductor: [1, 0, 7, 1],
      // Возвраты эффектов: сверху полоса, снизу ручки эффекта
      delay: [5, 7, 1, 1],
      reverb: [6, 7, 1, 1],
      master: [3, 8, 2, 1]
    }
  }
})
