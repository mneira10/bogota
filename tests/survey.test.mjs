import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Scene, Texture, TextureLoader } from 'three'
import { districtTextures } from '../src/district.ts'
import { roadMaterial } from '../src/roads.ts'
import { Explorer } from '../src/explore.ts'
import { destinations, makeElevation, terrainCells } from '../src/geography.ts'
import cells from '../src/patches.json' with { type: 'json' }
import { lanePosition, surfaceAt, surveyGeometry } from '../src/survey.ts'
import { along, distanceTo, Streets } from '../src/streets.ts'
import { makeTerrain } from '../src/terrain.ts'

const read = (name) => readFileSync('public/world/' + name)
const cell = cells.find((c) => c.id === 'calle146')
const { x, z } = cell
const { layers, lanes } = JSON.parse(read('patches/calle146/surface.json'))
const streets = new Streets(read('streets.bin').buffer)
const ground = makeElevation(
  read('elevation.bin').buffer,
  read('north/ground93.bin').buffer,
  terrainCells.map((c) => read('patches/' + c.id + '/terrain.bin').buffer),
)
const surveyedSurface = (u, v) => surfaceAt(cell, layers, u, v)

test('patch files match the registry and their cache keys', () => {
  const ids = new Set()
  for (const c of cells) {
    assert.ok(!ids.has(c.id))
    ids.add(c.id)
    const file = (name) => read('patches/' + c.id + '/' + name)
    assert.equal(
      createHash('sha256').update(file('aerial.jpg')).update(file('surface.json')).digest('hex').slice(0, 16),
      c.revision,
    )
    if (c.terrain)
      assert.equal(createHash('sha256').update(file('terrain.bin')).digest('hex'), c.terrain.revision)
  }
})

test('the patch is centred on the real junction, with a start on each intended surface', () => {
  const roads = [...streets.nearby(x, z, 10)].filter((s) => distanceTo(s, x, z) < 0.01)
  assert.deepEqual(new Set(roads.map((s) => s.name)), new Set(['Calle 146', 'Avenida Carrera 7']))
  assert.deepEqual(
    [0, 8, 19, 27, 50, 270].map((u) => surveyedSurface(x + u, z)),
    [0, 2, 0, 1, -1, undefined],
  )
  const target = destinations.find((d) => d.id === cell.id)
  assert.equal(target.x, x)
  assert.equal(target.z, z)
  for (const [mode, layer] of [
    ['walk', 1],
    ['drive', 0],
  ]) {
    const player = new Explorer()
    assert.ok(
      player.start(
        { ground, surface: ground, streets, blocked: () => false, surveyedSurface },
        mode,
        target,
        target,
      ),
    )
    assert.equal(surveyedSurface(player.x, player.z), layer)
    assert.equal(player.streetName, 'Avenida Carrera 7')
  }
})

test('the measured lane offsets keep traffic on both carriageways of Séptima', () => {
  let total = 0,
    outside = 0,
    previous = 0
  for (const s of streets.nearby(x, z, 200)) {
    if (s.name !== 'Avenida Carrera 7') continue
    for (let d = 0; d < s.length; d += 2) {
      const p = along(s, d)
      if (Math.hypot(p.x - x, p.z - z) > 200) continue
      for (const side of [-1, 1]) {
        const projected = along(s, d, lanePosition(lanes[s.id], d / s.length, side))
        const old = along(s, d, (side * s.half) / 2)
        if (surveyedSurface(old.x, old.z) !== 0) previous++
        if (surveyedSurface(projected.x, projected.z) !== 0) outside++
        total++
      }
    }
  }
  assert.ok(total > 500)
  assert.ok(outside < previous && outside / total < 0.01, JSON.stringify({ previous, outside, total }))
})

function area(r) {
  let sum = 0
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) sum += r[j] * r[i + 1] - r[j + 1] * r[i]
  return Math.abs(sum) / 20000
}

test('the mesh follows the terrain and preserves the surveyed areas and cutouts', () => {
  const g = surveyGeometry(cell, layers, ground)
  const { position: p, lane } = g.attributes
  const indices = g.index.array
  const coverage = layers.map(() => 0)
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2]
    const layer = lane.getW(a) - 3
    if (layer === 5) continue // vertical curb faces
    const u = (p.getX(a) + p.getX(b) + p.getX(c)) / 3
    const v = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3
    const gap = (p.getY(a) + p.getY(b) + p.getY(c)) / 3 - ground(u, v)
    assert.ok(Math.abs(gap - [0.115, 0.235, 0.25, 0.129, 0.129][layer]) < 0.001)
    coverage[layer] +=
      Math.abs(
        (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a)) - (p.getX(c) - p.getX(a)) * (p.getZ(b) - p.getZ(a)),
      ) / 2
  }
  layers.forEach((polys, i) => {
    const expected = polys.reduce(
      (sum, [outer, ...holes]) => sum + area(outer) - holes.reduce((a, h) => a + area(h), 0),
      0,
    )
    assert.ok(Math.abs(expected - coverage[i]) < 0.5, JSON.stringify({ i, expected, actual: coverage[i] }))
  })
  g.dispose()
})

test('the hill grid crosses four terrain chunks with no duplicate ground underneath', () => {
  const { west, north, size, step } = cell.terrain
  assert.ok(Math.abs(ground(x, z) - 2571) < 1)
  const crossfall = (h) => Math.abs(h(x + 3, z) - h(x - 3, z))
  const fallback = makeElevation(read('elevation.bin').buffer)
  assert.ok(crossfall(ground) < crossfall(fallback) * 0.6)
  for (let d = 0; d <= size; d += step) {
    for (const e of [0, size]) {
      assert.equal(ground(west + d, north + e), fallback(west + d, north + e))
      assert.equal(ground(west + e, north + d), fallback(west + e, north + d))
    }
  }
  let count = 0
  for (const { geometry: g } of makeTerrain(ground, new Texture(), {}).children) {
    const p = g.attributes.position,
      idx = g.index.array
    if (
      p.getX(0) >= west + size ||
      p.getZ(0) >= north + size ||
      p.getX(p.count - 1) <= west ||
      p.getZ(p.count - 1) <= north
    )
      continue
    for (let i = 0; i < idx.length; i += 3) {
      const u = (p.getX(idx[i]) + p.getX(idx[i + 1]) + p.getX(idx[i + 2])) / 3
      const v = (p.getZ(idx[i]) + p.getZ(idx[i + 1]) + p.getZ(idx[i + 2])) / 3
      if (u > west && u < west + size && v > north && v < north + size) count++
    }
  }
  assert.equal(count, 2 * (size / step) ** 2)
})

test('only a complete, current photo and street pair can hide the base roads', async (t) => {
  const scene = new Scene()
  let now = 1000
  t.mock.method(performance, 'now', () => now)
  t.mock.method(TextureLoader.prototype, 'loadAsync', async () => new Texture())
  let finish
  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  const tile = districtTextures(scene, ground)
  const active = () => roadMaterial.uniforms.surveyed.value.some((v) => v.z)
  const tick = () => new Promise((resolve) => setImmediate(resolve))
  const visit = async (u, v) => {
    now += 500
    tile.update(u, v)
    await tick()
  }
  await visit(x, z)
  assert.ok(!active())
  finish({ ok: false })
  await tick()
  assert.equal(tile.surface(x, z), undefined)
  assert.ok(!active())
  now += 31000
  await visit(x, z)
  await visit(0, 0)
  const ok = { ok: true, json: async () => ({ layers, lanes }) }
  finish(ok)
  await tick()
  assert.ok(!active())
  await visit(x, z)
  finish(ok)
  await tick()
  assert.equal(tile.surface(x, z), 0)
  assert.ok(active())
  assert.equal(scene.children.length, 1)
  await visit(0, 0)
  assert.ok(!active())
  assert.equal(scene.children.length, 0)
})
