import * as z from 'zod'

import { Id, Cell } from './primitives.ts'

// Раскладка стены: плитки на сетке [колонка, ряд, ширина, высота].

export const Layout = z.strictObject({
  cols: z.number().int().positive(),
  rows: z.number().int().positive(),
  // Размер ячейки [ширина, высота] в пикселях стены
  cell: z.tuple([z.number().positive(), z.number().positive()]),
  // Зазор между плитками; rowGap — между рядами
  gap: z.number().min(0),
  rowGap: z.number().min(0).optional(),
  // Подписи рядов сверху вниз
  rowLabels: z.array(z.string()).optional(),
  modulators: z.record(Id, Cell).optional(),
  voices: z.record(Id, Cell).optional(),
  // Голоса с раскрывающимся секвенсором (или панелью правила дирижёра)
  sequencers: z.array(Id).optional(),
  sequencerHeight: z.number().positive().optional(),
  // Наименьшая высота карты дирижёра: сама карта растёт по числу строк
  conductorMapHeight: z.number().positive().optional(),
  // Ряд узких полос каналов голосов
  channels: z.strictObject({ row: z.number().int().min(0) }).optional(),
  buses: z.record(Id, Cell).optional(),
  // Части системы: conductor, master, возвраты эффектов (delay, reverb)
  system: z.record(Id, Cell).optional()
})
