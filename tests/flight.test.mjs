import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Flight, limit, northLimit, start } from '../src/flight.ts'
import { destinations, makeElevation, sites, mapRadius } from '../src/geography.ts'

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

test('a tower triggers a gradual pull-up and release with no altitude or pitch step', () => {
  const tower = { ...surface, obstacle: (_x, z) => (z <= 0 && z >= -48 ? 2793 : 0) }
  for (const fps of [30, 60, 120]) {
    for (const [z, climb] of [
      [800, 0],
      [75, 0],
      [8, -1],
    ]) {
      const f = new Flight()
      Object.assign(f, { x: 0, z, y: 2620, heading: 0, pitch: climb * 0.5 })
      let start,
        low = Infinity
      for (let i = 0; i < fps * 32; i++) {
        const y = f.y,
          pitch = f.pitch
        f.step(1 / fps, { turn: 0, climb, power: 0 }, tower)
        if (f.assistance) start ??= f.z
        assert.ok(Math.abs(f.y - y) <= f.speed / fps + 0.00001, 'vertical motion never teleports')
        assert.ok(Math.abs(f.pitch - pitch) * fps < 0.61, 'pitch rate bounded through recovery')
        assert.ok(f.y > tower.ground(f.x, f.z))
        if (tower.obstacle(f.x, f.z)) low = Math.min(low, f.y - 2793)
      }
      assert.ok(low > 14 && low < 36, 'passes over the roof')
      if (z === 800) assert.ok(start > 500 && start < 760)
      assert.ok(f.z < -100 && Math.abs(f.pitch) < 0.01)
      if (!climb) assert.equal(f.assistance, '')
    }
  }
})

test('a sudden obstacle during a bank trades forward speed for climb time', () => {
  const f = new Flight()
  Object.assign(f, { x: 0, z: 0, y: 2620, heading: 0, speed: 64, throttle: 1 })
  const city = { ...surface, obstacle: (x, z) => (x >= 27 && x <= 117 && z < -55 && z > -200 ? 2810 : 0) }
  let over = false
  for (let i = 0; i < 60 * 27; i++) {
    const y = f.y
    f.step(1 / 60, { turn: i < 125 ? 1 : 0, climb: 0, power: 0 }, city)
    assert.ok(Math.abs(y - f.y) < 0.65)
    const roof = city.obstacle(f.x, f.z)
    assert.ok(f.y > roof)
    if (roof) over = true
  }
  assert.ok(over && f.z < -210)
})

test('a blocked loop is declined before inversion and a clear path stays level', () => {
  const f = new Flight()
  Object.assign(f, { x: 0, z: 0, y: 2620, heading: 0 })
  const rear = { ...surface, obstacle: (x, z) => (z > 22 && z < 45 ? 2780 : 0) }
  f.loop()
  fly(f, 4, {}, rear)
  assert.equal(f.loopAngle, 0)
  assert.equal(f.y, 2620)
  assert.ok(f.z < -190)
})

test('switching to the helicopter holds position through a turn and a long hover', () => {
  const f = new Flight()
  fly(f, 3, { turn: -1 })
  const { x, y, z, heading, distance, elapsed } = f
  f.switchAircraft('helicopter', surface)
  assert.equal(f.heading, heading)
  f.loop()
  fly(f, 2, { turn: 1 })
  assert.equal(f.loopAngle, 0)
  assert.ok(f.heading > heading)
  const turned = f.heading
  fly(f, 120)
  assert.deepEqual([f.x, f.y, f.z, f.heading], [x, y, z, turned])
  assert.equal(f.speed, 0)
  assert.equal(f.distance, distance)
  assert.ok(f.elapsed > elapsed + 121)
})

test('the helicopter can climb vertically, reverse and brake to a complete stop', () => {
  const f = new Flight('helicopter')
  f.heading = 0
  fly(f, 2, { climb: 1 })
  assert.ok(f.y > start.y && f.climbRate > 0)
  assert.deepEqual([f.x, f.z], [start.x, start.z])
  const altitude = f.y
  fly(f, 2, { power: 1 })
  assert.ok(f.z < start.z && f.speed > 0 && f.pitch < 0)
  assert.equal(f.y, altitude)
  fly(f, 1)
  const stop = f.z
  fly(f, 2, { power: -1, climb: -1 })
  assert.ok(f.z > stop && f.speed < 0 && f.y < altitude)
  fly(f, 1)
  const { x, y, z, distance } = f
  fly(f, 20)
  assert.deepEqual([f.x, f.y, f.z, f.distance, f.speed, f.climbRate], [x, y, z, distance, 0, 0])
})

test('helicopter clearance crosses a tower in either direction without lifting a stationary hover', () => {
  const city = { ...surface, obstacle: (_, z) => (z <= 0 && z > -48 ? 2793 : 0) }
  for (const power of [1, -1]) {
    const f = new Flight('helicopter')
    Object.assign(f, { x: 0, y: 2600, z: 100, heading: power > 0 ? 0 : Math.PI })
    fly(f, 3, {}, city)
    assert.equal(f.y, 2600)
    for (let i = 0; i < 60 * 25; i++) {
      const y = f.y
      fly(f, 1 / 60, { power, climb: -1 }, city)
      assert.ok(Math.abs(f.y - y) < 0.3)
      assert.ok(f.y > Math.max(city.ground(f.x, f.z), city.obstacle(f.x, f.z)))
    }
    assert.ok(f.z < -60)
  }
})

test('a helicopter stays within the map, terrain and altitude limits', () => {
  const f = new Flight('helicopter')
  Object.assign(f, { x: limit - 1, z: -northLimit + 1, y: 5098, heading: Math.PI / 4 })
  fly(f, 3, { power: 1, climb: 1 })
  assert.deepEqual([f.x, f.y, f.z, f.speed], [limit, 5100, -northLimit, 0])
  f.y = surface.ground() + 45
  fly(f, 5, { climb: -1 })
  assert.ok(f.y > surface.ground() && f.climbRate === 0)
})

test('landmark jumps and downtown resets retain the helicopter, runway practice restores the plane', () => {
  const f = new Flight('helicopter')
  for (const site of destinations) {
    f.reset(site, ground)
    const { x, y, z } = f
    fly(f, 1, {}, { ...surface, ground })
    assert.equal(f.aircraft, 'helicopter')
    assert.equal(f.destination, site)
    assert.ok(Math.hypot(x - site.x, z - site.z) < 400)
    assert.deepEqual([f.x, f.y, f.z, f.speed], [x, y, z, 0])
  }
  f.reset()
  assert.equal(f.aircraft, 'helicopter')
  assert.equal(f.speed, 0)
  f.startRunway('landing', ground)
  assert.equal(f.aircraft, 'plane')
  assert.ok(f.speed > 0)
  f.switchAircraft('helicopter', surface)
  fly(f, 5, {}, { ...surface, ground })
  assert.equal(f.runwayMode, null)
  assert.equal(f.speed, 0)
  f.switchAircraft('plane', surface)
  fly(f, 1)
  assert.ok(f.speed > 0 && f.distance > 0)
})
