import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { createCity } from '../src/city.ts'
import { Explorer } from '../src/explore.ts'
import { Flight } from '../src/flight.ts'
import { makeElevation, sites } from '../src/geography.ts'
import { clearRunway } from '../src/runway.ts'
import { along, distanceTo, Streets } from '../src/streets.ts'
import { Traffic } from '../src/traffic.ts'

const read = (name) => readFileSync('public/world/' + name + '.bin').buffer
const streets = new Streets(read('streets'), clearRunway)
const ground = makeElevation(read('elevation'), read('north/ground93'))
const city = createCity(
  new THREE.Scene(),
  ground,
  read('buildings'),
  read('trees'),
  (x, z) => (clearRunway(x, z, 15) ? -100 : streets.clearance(x, z)),
  read('skyline'),
)
const world = { ...city, ground, streets }
const travel = (p, seconds, input = {}, map = world) => {
  for (let i = 0; i < seconds * 60; i++) p.step(1 / 60, { turn: 0, power: 0, climb: 0, ...input }, map)
}

test('street network connects roads and busways without entering the airport strips', () => {
  assert.ok(streets.edges.length > 125000)
  assert.ok(streets.edges.filter((s) => s.bus).length > 3500)
  for (const road of streets.edges) {
    const p = along(road, road.length / 2)
    assert.ok(!clearRunway(p.x, p.z, 8))
    assert.ok(Number.isFinite(road.dx + road.dz) && road.length > 0 && road.half >= 2.5)
  }
  const start = streets.nearest(2394, 760)
  assert.equal(start.name, 'Avenida Calle 26')
  assert.ok(!start.bus)
  const next = streets.continuation(start, 1)
  assert.equal(next.road.name, start.name)
  const p = along(start, start.length)
  assert.ok(distanceTo(next.road, p.x, p.z) < 0.01)
})

test('holding a dive on every map approach clears the skyline without a jump', () => {
  for (const site of sites) {
    const plane = new Flight()
    plane.reset(site, ground)
    let closest = Infinity
    for (let i = 0; i < 60 * 30; i++) {
      const y = plane.y
      plane.step(1 / 30, { turn: 0, climb: -1, power: 0 }, world)
      const { x, z } = plane
      closest = Math.min(closest, Math.hypot(x - site.x, z - site.z))
      assert.ok(plane.y - Math.max(ground(x, z), city.obstacle(x, z)) > 23, site.id)
      assert.ok(Math.abs(plane.y - y) <= plane.speed / 30, site.id)
    }
    assert.ok(closest < 5, site.id)
  }
})

test('all map destinations have clear taxi and pedestrian starts', () => {
  const p = new Explorer()
  for (const site of sites) {
    for (const mode of ['drive', 'walk']) {
      assert.ok(p.start(world, mode, site, site), site.id)
      assert.equal(p.mode, mode)
      assert.ok(Number.isFinite(p.y))
      assert.ok(!world.blocked(p.x, p.z, mode === 'drive' ? 0.9 : 0.33), site.id)
      if (mode === 'walk') assert.ok(Math.hypot(p.x - site.x, p.z - site.z) <= 230.01, site.id)
      else assert.ok(streets.clearance(p.x, p.z) < 0)
    }
  }
})

test('the Calle 93A link starts on the sidewalk facing the restaurant frontages', () => {
  const p = new Explorer()
  const park = sites.find((s) => s.id === 'parque93')
  assert.ok(p.start(world, 'walk', park, park, 'calle93a'))
  assert.equal(p.streetName, 'Calle 93A')
  assert.ok(streets.clearance(p.x, p.z) > 1)
  assert.ok(!world.blocked(p.x, p.z, 0.4))
  const c = Math.cos(park.rotation),
    s = Math.sin(park.rotation)
  // Both signs fit within a narrow portrait camera's horizontal field of view.
  for (const u of [34, 56]) {
    const dx = park.x + u * c + 58 * s - p.x
    const dz = park.z - u * s + 58 * c - p.z
    assert.ok((Math.sin(p.heading) * dx - Math.cos(p.heading) * dz) / Math.hypot(dx, dz) > Math.cos(0.36))
  }
  p.switchMode(world)
  assert.equal(p.mode, 'drive')
  assert.ok(!world.blocked(p.x, p.z, 0.9))
})

test('drive, park, walk and get back into the same taxi', () => {
  const p = new Explorer()
  p.start(world, 'drive')
  assert.equal(p.streetName, 'Avenida Calle 26')
  travel(p, 5, { climb: 1 })
  assert.ok(p.speed > 16 && p.distance > 50)
  const parked = { x: p.x, z: p.z, heading: p.heading }
  p.switchMode(world)
  assert.equal(p.speed, 0)
  assert.deepEqual(p.parked, parked)
  travel(p, 3, { power: 1, turn: 0.1 })
  assert.ok(Math.hypot(p.x - parked.x, p.z - parked.z) > 2)
  p.switchMode(world)
  assert.equal(p.mode, 'drive')
  assert.equal(p.x, parked.x)
  assert.equal(p.z, parked.z)
  assert.equal(p.heading, parked.heading)
  assert.equal(p.parked, undefined)
})

test('a wall stops both modes, and reversing gets the taxi moving again', () => {
  const wall = { ...world, blocked: (x, z, r) => z - r <= -8 }
  const p = new Explorer()
  travel(p, 4, { power: 1 }, wall)
  assert.ok(p.z >= -6 && p.z < -5.5)
  assert.equal(p.speed, 0)
  travel(p, 2, { power: -1 }, wall)
  assert.ok(p.z > -3 && p.speed < 0)
  p.switchMode(wall)
  p.heading = 0
  travel(p, 10, { climb: 1 }, wall)
  assert.ok(p.z >= -7.67 && p.z < -7.5)
  assert.equal(p.speed, 0)
})

test('traffic moves down the avenue, with red buses limited to busways', () => {
  const traffic = new Traffic()
  const step = () => traffic.step(streets, 2394, 760, true, 1 / 30)
  step()
  const buses = traffic.vehicles.filter((v) => v.road.bus)
  const taxis = traffic.vehicles.filter((v) => v.type === 0)
  assert.ok(buses.length > 0 && taxis.length > 0)
  const starts = new Map(traffic.vehicles.map((v) => [v, { x: v.x, z: v.z }]))
  for (let i = 0; i < 300; i++) step()
  for (const group of [buses, taxis]) {
    assert.ok(
      group.some(
        (v) => traffic.vehicles.includes(v) && Math.hypot(v.x - starts.get(v).x, v.z - starts.get(v).z) > 36,
      ),
    )
  }
  for (const v of traffic.vehicles) {
    assert.equal(v.type === buses[0].type, v.road.bus)
    assert.ok(distanceTo(v.road, v.x, v.z) < v.road.half)
  }
})

test('the taxi slows for traffic ahead and can pass in the next lane', () => {
  const traffic = new Traffic()
  traffic.step(streets, 2394, 760, true, 0.05)
  const lead = traffic.vehicles.find((v) => !v.road.bus)
  traffic.vehicles = [lead]
  const c = Math.cos(lead.heading),
    s = Math.sin(lead.heading)
  const x = lead.x - 5 * s,
    z = lead.z + 5 * c
  assert.equal(traffic.safeSpeed(x, z, lead.heading), lead.speed)
  assert.equal(traffic.safeSpeed(x + c * 3.5, z + s * 3.5, lead.heading), Infinity)
})

test('the taxi climbs Calle 116 smoothly, parks on the bridge, and can drive beneath on Carrera 9', () => {
  const flat = { streets, ground: () => 0, surface: () => 0, blocked: () => false }
  for (const [name, x, z, heading, lift] of [
    ['Avenida Calle 116', 7426.12, -7031.13, Math.atan2(-29, 10), 6.4],
    ['Avenida Carrera 9', 7284, -7160.5, Math.atan2(-51, -106), 0],
  ]) {
    const p = Object.assign(new Explorer(), { x, z, heading })
    for (let i = 0; i < 480; i++) {
      const deck = p.deck
      p.step(1 / 60, { turn: 0, power: 0, climb: 1 }, flat)
      assert.ok(Math.abs(p.deck - deck) < 0.08, 'abrupt change of level')
      assert.equal(p.streetName, name)
    }
    assert.ok(p.distance > 120)
    assert.equal(p.deck, lift)
    p.switchMode(flat)
    assert.equal(p.deck, lift)
    p.switchMode(flat)
    assert.equal(p.deck, lift)
  }
})
