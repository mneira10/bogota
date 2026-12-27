import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Flight, limit, start } from '../src/flight.ts'
import { makeElevation, sites, mapRadius } from '../src/geography.ts'

const surface = { ground: () => 2560, obstacle: () => 0 }
const ground = makeElevation(readFileSync('public/world/elevation.bin').buffer)
function fly(flight, seconds, input = {}, world = surface) {
  const controls = { turn: 0, climb: 0, power: 0, ...input }
  for (let n = 0; n < Math.round(seconds * 60); n++) flight.step(1 / 60, controls, world)
}
test('level flight travels in meters, turns coordinate with bank and release to level', () => {
  const f = new Flight()
  fly(f, 2)
  assert.ok(Math.abs(f.distance - 100) < 0.01)
  assert.equal(f.y, start.y)
  fly(f, 2, { turn: 1, climb: 1, power: 1 })
  assert.ok(f.heading > start.heading && f.bank > 0 && f.y > start.y)
  assert.equal(f.throttle, 1)
  fly(f, 4, { power: -1 })
  assert.ok(Math.abs(f.bank) < 0.001 && Math.abs(f.pitch) < 0.001)
  assert.equal(f.throttle, 0)
})
test('a loop goes inverted, then recovers at its starting point', () => {
  const f = new Flight()
  f.loop()
  fly(f, 3)
  assert.ok(Math.abs(f.loopAngle - Math.PI) < 0.001)
  assert.ok(f.y > start.y + 90)
  fly(f, 3)
  assert.equal(f.loopAngle, 0)
  assert.ok(Math.hypot(f.x - start.x, f.y - start.y, f.z - start.z) < 0.001)
})
test('reset interrupts maneuvers and points toward each selected landmark', () => {
  for (const site of sites) {
    const f = new Flight()
    f.loop()
    fly(f, 2)
    f.reset(site, ground)
    assert.equal(f.loopAngle, 0)
    assert.ok(f.y > ground(f.x, f.z) + 350)
    assert.ok(
      Math.hypot(
        f.x + Math.sin(f.heading) * (site.approachDistance ?? 1400) - site.x,
        f.z - Math.cos(f.heading) * (site.approachDistance ?? 1400) - site.z,
      ) < 1,
    )
    assert.ok(Math.abs(f.y - ground(site.x, site.z)) < 800)
  }
})
test('assist clears high terrain, buildings and a sustained dive', () => {
  const f = new Flight()
  const simulated = { ground, obstacle: (x, z) => (z > 1700 && z < 1840 ? 3020 : 0) }
  for (let n = 0; n < 90 * 60; n++) {
    fly(f, 1 / 60, { climb: -1 }, simulated)
    assert.ok(f.y > Math.max(ground(f.x, f.z), simulated.obstacle(f.x, f.z)))
  }
})
test('crossing the edge returns to the city even at low throttle or an oblique heading', () => {
  for (const angle of [0.01, 0.6, Math.PI / 2, 2.6, Math.PI - 0.01]) {
    for (const speed of [24, 50, 64]) {
      const f = new Flight()
      Object.assign(f, { x: limit + 1, z: 0, heading: angle, speed, throttle: (speed - 24) / 40 })
      let recovered = false
      for (let n = 0; n < 40 * 60; n++) {
        fly(f, 1 / 60)
        assert.ok(Math.abs(f.x) < mapRadius)
        if (f.x < limit - 110) {
          recovered = true
          break
        }
      }
      assert.ok(recovered)
    }
  }
})
test('world data has complete records and relief between El Campín and Monserrate', () => {
  assert.ok(ground(4948, 2696) - ground(2486, -1765) > 500)
  for (const [name, stride] of [
    ['buildings', 8],
    ['trees', 4],
  ]) {
    const file = readFileSync('public/world/' + name + '.bin')
    assert.equal(file.length % stride, 0)
    assert.ok(file.length / stride > 100_000)
  }
})
