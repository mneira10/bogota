import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { Scene, Texture } from 'three'
import { bakeBlock, readTiles } from '../src/blocks.ts'
import { makeElevation, parkGrid, sites } from '../src/geography.ts'
import { panels } from '../src/calle93a.ts'
import { parkSigns } from '../src/parkFacades.ts'
import { makeTerrain } from '../src/terrain.ts'
import { roadMesh } from '../src/roads.ts'
import { Streets } from '../src/streets.ts'
import { createCity } from '../src/city.ts'

const read = (path) => readFileSync('public/world/' + path + '.bin').buffer
const base = read('elevation')
const ground = makeElevation(base, read('north/ground93'))
const park = sites.find((s) => s.id === 'parque93')
function world(u, v) {
  const c = Math.cos(park.rotation),
    s = Math.sin(park.rotation)
  return [park.x + u * c + v * s, park.z - u * s + v * c]
}

test('Parque 93 retains the measured west-east rise and blends into the surrounding grid', () => {
  const { x, z } = park
  assert.ok(Math.abs(ground(x, z) - 2558.08) < 0.1)
  assert.ok(Math.abs(ground(x + 100, z) - ground(x - 100, z) - 3.06) < 0.07)
  const { west, north, size } = parkGrid
  for (let j = 0; j <= size; j++)
    for (const k of [0, size]) {
      for (const [x, z] of [
        [west + j, north + k],
        [west + k, north + j],
      ]) {
        const h = ground(x, z)
        for (const delta of [-0.001, 0.001]) {
          assert.ok(Math.abs(h - ground(x + delta, z)) < 0.001)
          assert.ok(Math.abs(h - ground(x, z + delta)) < 0.001)
        }
      }
    }
  const fallback = makeElevation(base)
  assert.equal(fallback(x - 100, z), fallback(x + 100, z))
  assert.equal(ground(7664, -7207), fallback(7664, -7207))
})

function triangles(geometry, check) {
  const p = geometry.attributes.position,
    idx = geometry.index.array
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i],
      b = idx[i + 1],
      c = idx[i + 2]
    const mean = (k) => (p.array[3 * a + k] + p.array[3 * b + k] + p.array[3 * c + k]) / 3
    check(mean(0), mean(1), mean(2))
  }
}

test('the terrain replaces the original cells exactly once and both street meshes stay on top', () => {
  const mesh = makeTerrain(ground, new Texture(), {})
  const { west, north, size, step } = parkGrid
  let count = 0
  for (const { geometry: g } of mesh.children) {
    const p = g.attributes.position
    if (p.getX(0) > west || p.getX(p.count - 1) < west || p.getZ(0) > north || p.getZ(p.count - 1) < north)
      continue
    triangles(g, (x, y, z) => {
      if (x > west && x < west + size && z > north && z < north + size) {
        count++
        assert.ok(Math.abs(ground(x, z) - y) < 0.001)
      }
    })
  }
  assert.equal(count, 2 * (size / step) ** 2)
  const network = new Streets(read('streets'))
  const edges = [...network.nearby(park.x, park.z, 280)]
  assert.ok(edges.length > 20)
  for (const near of [true, false]) {
    const road = roadMesh(edges, ground, near, network)
    triangles(road.geometry, (x, y, z) => {
      const gap = y - ground(x, z)
      assert.ok(gap > 0.04 && gap < 0.13, 'road at ' + [x, z] + ' offset ' + gap)
    })
  }
})

test('the central promenades and Calle 93A sidewalk stay clear under trees and over survey cells', () => {
  const scene = new Scene()
  const city = createCity(scene, ground, new ArrayBuffer(0), new ArrayBuffer(0))
  const mesh = scene.getObjectByName('parque93').children[0]
  const { position: p, aboveGround } = mesh.geometry.attributes
  for (let i = 0; i < p.count; i++) {
    const rise = ground(...world(p.getX(i), p.getZ(i))) - ground(park.x, park.z)
    assert.ok(Math.abs(p.getY(i) - aboveGround.getX(i) - rise) < 0.001)
  }
  for (const v of [-9.8, 9.8, 34.2]) {
    let last
    for (let i = -580; i <= 750; i++) {
      const [x, z] = world(i / 10, v)
      assert.equal(city.blocked(x, z, 0.33), false, 'blocked at ' + [i / 10, v])
      const y = city.surface(x, z)
      assert.ok(y - ground(x, z) < 0.55)
      if (last) assert.ok(Math.abs(y - last) < 0.12, 'step at ' + [i / 10, v])
      last = y
    }
  }
  assert.ok(city.blocked(...world(-21, 37.5), 0.33))
  assert.ok(city.blocked(...world(63, 36.3), 0.33))
})

test('each named park façade matches one exterior edge in the current cadastral tile', () => {
  const raw = gunzipSync(read('blocks/2_-3'))
  const data = readTiles(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)).get(693)
  const { slabs, matrices } = bakeBlock(data, ground, 693)
  const counts = parkSigns.map(() => 0)
  for (let i = 3; i < slabs.length; i += 4) {
    const face = Math.floor(slabs[i] / 100)
    if (face > 0) counts[face - 1]++
  }
  assert.deepEqual(
    counts,
    parkSigns.map(() => 4),
  )
  assert.ok(matrices.every(Number.isFinite))
})

test('Calle 93A panels face the park, in photo order and set back from the glass', () => {
  const raw = gunzipSync(read('blocks/2_-3'))
  const data = readTiles(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)).get(693)
  const { vertices, normals, slabs, uv } = bakeBlock(data, ground, 693)
  const c = Math.cos(park.rotation),
    s = Math.sin(park.rotation)
  const positions = {}
  for (let i = 0; i < slabs.length / 4; i++) {
    if (slabs[4 * i + 3] !== -3) continue
    const x = (vertices[3 * i] + vertices[3 * i + 6]) / 2 - park.x
    const z = (vertices[3 * i + 2] + vertices[3 * i + 8]) / 2 - park.z
    const row = (1 - uv[2 * i + 3]) * 2048 - 2
    const h = (uv[2 * i + 3] - uv[2 * i + 1]) * 2048 + 4
    const [name] = Object.entries(panels).find(([, bounds]) => bounds[0] === row && bounds[1] === h)
    assert.ok(!positions[name])
    assert.ok(uv[2 * i] > uv[2 * i + 4], 'text should read left to right')
    assert.ok(normals[3 * i] * s + normals[3 * i + 2] * c < -0.99)
    positions[name] = [x * c - z * s, x * s + z * c]
    i += 3
  }
  // The lot vertices are quantized to a half-metre grid.
  const centers = { arches: [34, 58], garden: [43, 58], fish: [56.5, 57.4], plaque: [35.2, 51.9] }
  for (const [name, [u, v]] of Object.entries(centers)) {
    const [x, z] = positions[name]
    assert.ok(Math.hypot(x - u, z - v) < 0.5, name)
  }
})

test('Calle 93A paint stays aligned across both lanes and stops short of the intersection', () => {
  const streets = new Streets(read('streets'))
  const road = [...streets.nearby(park.x, park.z, 100)].find((s) => s.name === 'Calle 93A')
  const { lane, junction } = roadMesh([road], ground, true, streets).geometry.attributes
  const rows = new Map()
  for (let i = 0; i < lane.count; i++) {
    const t = lane.getY(i)
    const distance = junction.getY(i)
    const existing = rows.get(t)
    if (existing !== undefined) assert.ok(Math.abs(existing - distance) < 0.001)
    rows.set(t, distance)
  }
  assert.ok(rows.get(0) < 0)
  assert.ok(rows.get(Math.max(...rows.keys())) < 0)
  assert.ok(Math.max(...rows.values()) > 10)
})
