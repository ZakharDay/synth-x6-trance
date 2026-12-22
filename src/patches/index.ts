import type { PatchInput } from '../schema/patch.ts'

import v001 from './patch-v001-island.ts'
import v002 from './patch-v002-dune.ts'
import v003 from './patch-v003-orbit.ts'
import v004 from './patch-v004-aurora.ts'
import v005 from './patch-v005-seed.ts'

// Все версии патча. Новая версия — новый файл patch-vNNN-<имя>.ts,
// импорт здесь и строка в списке. По умолчанию играет первая,
// остальные — по ссылкам на экране входа и в отладке.
const patches: PatchInput[] = [v001, v002, v003, v004, v005]

function listPatches() {
  return patches.map(({ meta }) => ({ id: meta.id, title: meta.title }))
}

// ?patch=v001 (или ?patch=001) выбирает версию, ?seed=123 подменяет seed
function resolvePatchFromUrl(search = window.location.search) {
  const query = new URLSearchParams(search)
  const wanted = query.get('patch')
  const seed = query.has('seed') ? Number(query.get('seed')) : undefined

  let patch = patches[0]!

  if (wanted) {
    const id = wanted.startsWith('v') ? wanted : `v${wanted}`
    const found = patches.find((p) => p.meta.id === id)

    if (found) {
      patch = found
    } else {
      console.warn(`Патч ${wanted} не найден, играет ${patch.meta.id}`)
    }
  }

  return { patch, seed: Number.isFinite(seed) ? seed : undefined }
}

export { patches, listPatches, resolvePatchFromUrl }
