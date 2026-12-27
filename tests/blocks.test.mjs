import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Scene } from 'three'
import { bakeBlock, buildBlock, createDistricts, readTiles } from '../src/blocks.ts'
import { materials } from '../src/architecture.ts'
import { makeElevation } from '../src/geography.ts'

const path = 'public/world/'
const read = (file) => readFileSync(path + file)
const skyline = read('skyline.bin').buffer
const ground = makeElevation(read('elevation.bin').buffer)
const unpack = (buf) => readTiles(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))

test('walls, roof triangles and collision follow the same concave outline and courtyard', () => {
  const data = new Int16Array([
    10, 0x8006, 0, 0, 80, 0, 80, 40, 40, 40, 40, 80, 0, 80, 4, 10, 10, 10, 20, 20, 20, 20, 10,
  ])
  const { geometry, blocked } = buildBlock(
    data,
    bakeBlock(data, () => 0),
  )
  assert.ok(blocked(2, 12, 0.3))
  assert.ok(!blocked(7, 7, 0.3))
  assert.ok(blocked(5.2, 7, 0.3))
  assert.ok(!blocked(30, 30, 1))
  assert.ok(blocked(20.4, 30, 0.6))
  const p = geometry.attributes.position,
    index = geometry.index.array
  let area = 0
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2]
    if (geometry.attributes.normal.getY(a) !== 1) continue
    area +=
      0.5 *
      ((p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) - (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a)))
  }
  assert.equal(area, 40 * 40 - 20 * 20 - 5 * 5)
})

test('every skyline tile has a matching compressed local tile with well-formed rings', () => {
  const high = readTiles(skyline)
  function count(data, sky) {
    let i = 0,
      n = 0
    while (i < data.length) {
      const floors = data[i++] & 255
      if (floors < 1 || floors > 80 || sky !== floors >= 5) assert.fail('Invalid floor count')
      let ring
      do {
        ring = data[i++]
        const length = ring & 32767
        if (length < 3 || i + length * 2 > data.length) assert.fail('Invalid contour')
        i += length * 2
      } while (ring < 0)
      n++
    }
    return n
  }
  let localParts = 0,
    highParts = 0
  for (const file of readdirSync(path + 'blocks/')) {
    const group = unpack(gunzipSync(read('blocks/' + file)))
    for (const [id, data] of group) {
      assert.ok(high.has(id))
      highParts += count(high.get(id), true)
      localParts += count(data, false)
      high.delete(id)
    }
  }
  assert.equal(high.size, 0)
  assert.ok(highParts > 50000 && localParts > 900000)
})

test('tower heights are available before streaming, including when local data fails', async () => {
  const scene = new Scene()
  let height = 0
  const districts = createDistricts(
    scene,
    ground,
    materials().walls,
    skyline,
    (x, z, y) => {
      if (Math.hypot(x - 3603, z - 1919) < 25) height = Math.max(height, y)
    },
    async () => {
      throw Error('offline')
    },
  )
  assert.ok(height > ground(3603, 1919) + 100)
  assert.equal(scene.children.length, 0)
  districts.update(3603, 1919)
  await new Promise((resolve) => setImmediate(resolve))
  assert.ok(scene.children.length)
  assert.equal(districts.replaces(402), false)
  for (const mesh of scene.children)
    for (const a of Object.values(mesh.geometry.attributes)) assert.ok(a.array.every(Number.isFinite))
})

test('a sloping lot has a continuous foundation and a ridge above all four eaves', () => {
  const data = new Int16Array([2, 4, 0, 0, 32, 0, 32, 16, 0, 16])
  const ground = (x, z) => 2500 + x * 0.9 + z * 0.15
  const baked = bakeBlock(data, ground)
  const { geometry } = buildBlock(data, baked)
  const p = geometry.attributes.position,
    slab = geometry.attributes.slab
  const eave = p.getY(0)
  assert.ok(eave > ground(16, 8))
  assert.ok(p.getY(4) > eave && p.getY(4) === p.getY(5))
  assert.equal(slab.getW(4), -2)
  let bottoms = 0
  for (let i = 6; i < p.count; i++) {
    if (p.getY(i) === eave) continue
    assert.ok(p.getY(i) < ground(p.getX(i), p.getZ(i)))
    bottoms++
  }
  assert.equal(bottoms, 8)
  const indices = geometry.index.array
  for (let i = 0; i < 18; i += 3) {
    const [a, b, c] = indices.slice(i, i + 3)
    const normal =
      (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) - (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a))
    assert.ok(normal > 0)
  }
})
