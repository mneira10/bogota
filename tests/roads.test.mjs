import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeElevation, sites } from '../src/geography.ts'
import { roadMesh } from '../src/roads.ts'
import { along, deckHeight, Streets, streetIntervals } from '../src/streets.ts'

const read = (name) => readFileSync('public/world/' + name + '.bin').buffer
const streets = new Streets(read('streets'))
const ground = makeElevation(read('elevation'))

test('all four roads around Usaquén cross the site boundary and still meet at the corners', () => {
  const site = sites.find((s) => s.id === 'usaquen')
  const names = ['Calle 118', 'Calle 119', 'Carrera 6', 'Carrera 6A']
  const roads = [...streets.nearby(site.x, site.z, 62)]
  const endpoints = new Map()
  for (const s of roads) {
    for (const t of [0, s.length]) {
      const key = [s.x + t * s.dx, s.z + t * s.dz].map((v) => v.toFixed(2)).join(',')
      if (!endpoints.has(key)) endpoints.set(key, new Set())
      endpoints.get(key).add(s.name)
    }
  }
  for (const street of names.slice(0, 2))
    for (const avenue of names.slice(2))
      assert.ok(
        [...endpoints.values()].some((names) => names.has(street) && names.has(avenue)),
        street + ' at ' + avenue,
      )
})

test('a street crossing a landmark keeps both approaches, including a reversed segment', () => {
  const site = sites.find((s) => s.id === 'colpatria')
  const { x, z } = site
  for (const sign of [-1, 1]) {
    const pieces = streetIntervals(x - sign * 74, z, x + sign * 74, z)
    assert.equal(pieces.length, 2)
    assert.equal(pieces[0][0], 0)
    assert.equal(pieces[1][1], 1)
    assert.ok(pieces[0][1] > 0.1 && pieces[0][1] < 0.4)
    assert.ok(pieces[1][0] > 0.6 && pieces[1][0] < 0.9)
  }
})

test('every surface triangle in at-grade hillside streets is above and close to the terrain in both views', () => {
  const steep = streets.edges
    .filter((s) => !s.bridge && !s.ramp)
    .filter((s) => Math.abs(ground(s.x, s.z) - ground(s.x + s.dx * s.length, s.z + s.dz * s.length)) > 9)
    .slice(0, 128)
  assert.equal(steep.length, 128)
  for (const local of [false, true]) {
    const { geometry } = roadMesh(steep, ground, local, streets)
    const p = geometry.attributes.position,
      idx = geometry.index.array
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, c] = idx.subarray(i, i + 3)
      const x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3
      const z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3
      const gap = (p.getY(a) + p.getY(b) + p.getY(c)) / 3 - ground(x, z)
      if (gap < 0.04 || gap > 0.13) assert.fail('Road height error at ' + [x, z, gap].join(', '))
    }
    geometry.dispose()
  }
})

test('both kerbs meet at the same coordinates on a bend between separate render tiles', () => {
  const a = { id: 1, x: 0, z: 0, dx: 1, dz: 0, length: 40, half: 4, name: 'Bend' }
  const b = { ...a, id: 2, x: 40, dx: 0.8, dz: 0.6, half: 3.5 }
  const world = { nearby: (_x, _z) => [a, b], clearance: () => Infinity }
  const ends = (road, t) => {
    const { geometry } = roadMesh([road], ground, true, world)
    const { position: p, lane } = geometry.attributes
    const points = new Set()
    for (let i = 0; i < p.count; i++) {
      if (lane.getY(i) === t && Math.abs(lane.getX(i)) === road.half)
        points.add([p.getX(i), p.getZ(i)].join(','))
    }
    return points
  }
  const edge = ends(a, 40)
  assert.equal(edge.size, 2)
  assert.deepEqual(edge, ends(b, 0))
})

test('bridge deck and ramp heights agree at every connected end in the street network', () => {
  const bridges = streets.edges.filter((s) => s.bridge)
  assert.ok(bridges.length > 1000)
  for (const s of streets.edges) {
    if (!s.ramp && !s.bridge) continue
    for (const t of [0, s.length]) {
      const p = along(s, t)
      for (const adjacent of streets.nearby(p.x, p.z, 0.01)) {
        if (adjacent === s) continue
        for (const u of [0, adjacent.length]) {
          const q = along(adjacent, u)
          if (Math.hypot(q.x - p.x, q.z - p.z) < 0.01)
            assert.ok(Math.abs(deckHeight(s, t) - deckHeight(adjacent, u)) < 0.001)
        }
      }
    }
  }
  const road = bridges.find((s) => s.name === 'Avenida Calle 116' && s.length > 60)
  for (const near of [true, false]) {
    const mesh = roadMesh([road], ground, near, streets)
    const p = mesh.geometry.attributes.position
    assert.ok(mesh.children.length)
    for (let i = 0; i < p.count; i++) {
      const lift = p.getY(i) - ground(p.getX(i), p.getZ(i))
      assert.ok(lift > 6.43 && lift < 6.54)
    }
    mesh.geometry.dispose()
    for (const child of mesh.children) child.geometry.dispose()
  }
})
