import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gzipSync } from 'node:zlib'
import { DepthTexture, Matrix4, Vector3 } from 'three'
import { neighborhood } from '../build/neighborhood.mjs'
import { makeElevation } from '../src/geography.ts'
import { elevation, half, park, radius, world } from '../src/isometry/district.ts'
import { neighborhoodModel } from '../src/isometry/model.ts'
import { palette } from '../src/isometry/paint.ts'
import { slope, View } from '../src/isometry/view.ts'
import { parkSigns } from '../src/parkFacades.ts'
import { Streets } from '../src/streets.ts'

const read = (name) => readFileSync('public/world/' + name + '.bin').buffer
const district = neighborhood()
const ground = elevation(district)

test('the map extract preserves survey heights and street connections without shipping citywide data', () => {
  assert.ok(gzipSync(JSON.stringify(district)).length < 150000)
  const survey = makeElevation(read('elevation'), read('north/ground93'))
  for (let u = -half; u <= half; u += 12.5) {
    for (let v = -half; v <= half; v += 12.5) {
      const { x, z } = world(u, v)
      assert.ok(Math.abs(ground(x, z) - survey(x, z)) < 0.006)
    }
  }
  const streets = new Streets(Uint8Array.from(district.streets).buffer)
  const city = new Streets(read('streets'))
  const nearby = (network) => [...network.nearby(park.x, park.z, half)].map(({ id, ...s }) => s)
  assert.ok(nearby(streets).some((s) => s.name === 'Calle 93A'))
  assert.deepEqual(nearby(streets), nearby(city))
  assert.ok(district.trees.every(([x, z]) => radius(x, z) < half))
})

test('the scene keeps all seven frontage profiles, the restaurant panels and whole buildings inside the cut', () => {
  const paint = palette(new DepthTexture(2048, 2048), new Matrix4(), new Vector3())
  const scene = neighborhoodModel(district, ground, paint)
  const facades = new Set()
  let panels = 0
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return
    const { position, slab } = mesh.geometry.attributes
    assert.ok(position.array.every(Number.isFinite))
    if (mesh.isInstancedMesh) assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
    if (!slab) return
    for (let i = 0; i < position.count; i++) {
      const kind = slab.getW(i)
      if (kind >= 100) facades.add(Math.floor(kind / 100))
      if (kind === -3) panels++
      assert.ok(radius(position.getX(i), position.getZ(i)) <= half)
    }
  })
  assert.equal(facades.size, parkSigns.length)
  assert.equal(panels, 4 * 4)
})

test('at all four bearings the axes are equally foreshortened and gestures preserve the point under the fingers', () => {
  for (const [w, h] of [
    [390, 844],
    [1440, 900],
  ]) {
    const view = new View()
    view.resize(w, h)
    const start = view.bearing
    for (let i = 0; i < 4; i++) {
      for (const [u, v] of [
        [1, 0],
        [0, 1],
      ]) {
        const { x, y } = view.offset(u, v)
        assert.ok(Math.abs(Math.hypot(x, y) / view.pixels - Math.sqrt(1 - slope * slope)) < 1e-10)
      }
      const before = view.offset(-12, 6)
      view.move(31, -17, 1.6, before.x, before.y)
      const after = view.offset(-12, 6)
      assert.ok(Math.abs(after.x - before.x - 31) < 1e-8)
      assert.ok(Math.abs(after.y - before.y + 17) < 1e-8)
      view.move(0, 0, 1e5)
      assert.equal(view.zoom, view.max)
      view.move(1e5, 1e5)
      assert.ok(Math.max(Math.abs(view.u), Math.abs(view.v)) < half)
      view.move(0, 0, 0.00001)
      assert.equal(view.zoom, view.min)
      assert.ok(view.u === 0 && view.v === 0)
      view.move(0, 0, 1 / view.zoom)
      view.angle += Math.PI / 2
    }
    view.reset()
    assert.deepEqual([view.zoom, view.u, view.v, view.bearing], [1, 0, 0, start])
  }
})
