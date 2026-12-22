// patch-v005-seed
// Чистый лист: бочка, малый, хэт, бас. Одна секция, 160 BPM, одна нота — ля.
//
// Ни модуляторов, ни эффектов, ни сбивок: основа, на которую дальше
// кладутся слои.
//
// Время — в тактах (bars). Как устроен патч: docs/patch-guide.md

import { definePatch } from '../schema/patch.ts'

export default definePatch({
  format: 2,

  meta: {
    id: 'v005',
    name: 'seed',
    title: 'Seed',
    bpm: 160,
    root: 'A',
    scale: 'minor',
    harmonyScale: 'minor',
    seed: 5160
  },

  structure: {
    // 16 тактов при 160 BPM — 24 секунды, дальше по кругу
    cycleBars: 16,
    phraseBars: 16,
    phases: [{ id: 'main', name: 'Основа', bars: [0, 16], groove: 'main' }]
  },

  modulators: [],
  routes: [],

  voices: {
    kick: {
      name: 'Бочка',
      type: 'kick',
      channel: { bus: 'drums', volume: -4 },
      // Шестнадцатая при 160 BPM — 60 / 160 / 4 = 0.094 с: к ней бочка почти
      // затихла, и вступает бас. Тело на A1 — в тонику с басом
      params: { pitch: 55, punch: 2.9, pitchDecay: 0.028, decay: 0.125, click: 0.35, clickTone: 3500, drive: 1.3 }
    },
    bass: {
      name: 'Бас',
      type: 'bass',
      channel: { bus: 'bass', volume: -8 },
      params: { cutoff: 180, resonance: 1.5, envAmount: 650, envDecay: 0.055, gate: 0.6, sub: 0.8, saw: 0.42, detune: 5, attack: 0.004 }
    },
    snare: {
      name: 'Малый',
      type: 'snare',
      manual: true,
      channel: { bus: 'drums', volume: -7 },
      params: { tone: 190, snappy: 0.7, decay: 0.13 }
    },
    hats: {
      name: 'Хэт',
      type: 'hats',
      channel: { bus: 'drums', volume: -17 },
      params: { tone: 8500, openDecay: 0.13, openLevel: 0.8 }
    }
  },

  grooves: {
    main: {
      harmony: { chords: ['A1'] },
      patterns: {
        kick: 'X... X... X... X...',
        snare: '.... X... .... X...',
        'hats.open': '..x. ..x. ..x. ..x.',
        // Бас молчит на ударе бочки и заполняет три шестнадцатые после неё
        bass: '.xxx .xxx .xxx .xxx'
      }
    }
  },

  mix: {
    buses: {
      drums: { volume: 0 },
      bass: { volume: 0 }
    },
    // Бас под бочкой: на её хвосте он тише и к следующей ноте возвращается
    sidechain: { source: 'kick', buses: ['bass'], depth: 0.5, release: 0.16 },
    master: {
      volume: -2,
      chain: [
        { type: 'compressor', threshold: -6, ratio: 1.6, attack: 0.04, release: 0.35, knee: 10 },
        { type: 'limiter', threshold: -1 }
      ]
    }
  },

  conductor: {
    phases: {
      main: { layers: ['kick', 'snare', 'hats.open', 'bass'] }
    }
  },

  layout: {
    cols: 4,
    rows: 4,
    cell: [104, 116],
    gap: 3,
    rowGap: 30,
    rowLabels: ['дирижёр', 'голоса', 'каналы', 'шины · выход'],
    voices: {
      kick: [0, 1, 1, 1],
      snare: [1, 1, 1, 1],
      hats: [2, 1, 1, 1],
      bass: [3, 1, 1, 1]
    },
    sequencers: ['kick', 'snare', 'hats', 'bass'],
    sequencerHeight: 150,
    conductorMapHeight: 200,
    channels: { row: 2 },
    buses: {
      drums: [0, 3, 1, 1],
      bass: [1, 3, 1, 1]
    },
    system: {
      conductor: [0, 0, 4, 1],
      master: [2, 3, 2, 1]
    }
  }
})
