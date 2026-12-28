import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3 } from 'three'
import { createLandmark } from '../src/landmarks.ts'
import { makeElevation, sites, destinations, regions, mapRadius } from '../src/geography.ts'
import { Flight, limit, northLimit, start } from '../src/flight.ts'
import { chartLayout } from '../src/chart.ts'

const ground = makeElevation(readFileSync('public/world/elevation.bin').buffer)

test('each discoverable landmark has one valid model within its clearance bounds', () => {
  assert.equal(new Set(sites.map((s) => s.id)).size, sites.length)
  for (const site of sites) {
    const group = createLandmark(site.id)
    const { min, max } = new Box3().setFromObject(group)
    assert.equal(group.children.length, 1)
    assert.ok(max.y <= site.height + 0.1 && max.y > site.height - 2, site.name)
    assert.ok(Math.max(-min.x, max.x) * site.scale <= site.footprint[0] / 2 + 1, site.name)
    assert.ok(Math.max(-min.z, max.z) * site.scale <= site.footprint[1] / 2 + 1, site.name)
    for (const attribute of Object.values(group.children[0].geometry.attributes))
      assert.ok(attribute.array.every(Number.isFinite), site.name)
  }
})

test('each flight start reaches its landmark before the edge assist activates', () => {
  const world = { ground, obstacle: () => 0 }
  for (const site of destinations) {
    const f = new Flight()
    f.reset(site, ground)
    assert.equal(f.destination, site)
    assert.ok(f.x > -limit && f.x < limit && f.z > -northLimit && f.z < limit)
    for (let i = 0; i < 1800 && Math.hypot(f.x - site.x, f.z - site.z) > 5; i++) {
      f.step(1 / 60, { turn: 0, power: 0, climb: 0 }, world)
      assert.notEqual(f.assistance, 'Returning to the city', site.name)
    }
    assert.ok(Math.hypot(f.x - site.x, f.z - site.z) < 5, site.name)
    assert.ok(Math.abs(ground(site.x, site.z) + site.height * site.scale - f.y) < 650, site.name)
    f.reset()
    assert.equal(f.destination, undefined)
    assert.equal(f.approachDistance, 0)
  }
})

test('a fast northbound flight turns around within the available terrain texture', () => {
  const f = new Flight()
  Object.assign(f, { x: 8482, z: -11303, heading: 0, speed: 64, throttle: 1 })
  for (let i = 0; i < 30 * 60; i++) {
    f.step(1 / 60, { turn: 0, power: 0, climb: 0 }, { ground, obstacle: () => 0 })
    assert.ok(f.z > -mapRadius)
  }
  assert.ok(f.z > -northLimit + 100)
})

test('map filters keep every listed pin on the map and independently clickable', () => {
  const size = 880
  for (const filter of ['All', ...regions]) {
    for (const position of [start, ...destinations, { x: -limit, z: limit }, { x: limit, z: -northLimit }]) {
      const { markers } = chartLayout(position, filter, size)
      assert.deepEqual(
        markers.map((m) => m.site),
        destinations.filter((site) => filter === 'All' || site.region === filter),
      )
      for (const [i, m] of markers.entries()) {
        assert.ok(m.x >= 31 && m.y >= 31 && m.x <= size - 31 && m.y <= size - 31, m.site.name)
        assert.equal(m.site, destinations[m.number - 1])
        for (const n of markers.slice(0, i)) assert.ok(Math.hypot(m.x - n.x, m.y - n.y) > 62, m.site.name)
      }
    }
  }
})
