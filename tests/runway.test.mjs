import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { createAirport } from '../src/airport.ts'
import { Flight } from '../src/flight.ts'
import { makeElevation } from '../src/geography.ts'
import { clearRunway, directions, halfWidth, runways, runwayHeight } from '../src/runway.ts'

const ground = makeElevation(readFileSync('public/world/elevation.bin').buffer)
const world = { ground, obstacle: () => 0 }
const primary = runways[0]
const height = (f) => f.y - runwayHeight(ground, f.x, f.z)
function fly(f, seconds, controls = {}, fps = 60) {
  const input = { turn: 0, climb: 0, power: 0, ...controls }
  for (let i = 0; i < Math.round(seconds * fps); i++) {
    f.step(1 / fps, input, world)
    assert.ok(height(f) > 0.8)
  }
}

test('departure waits for throttle, rotates at speed, and hands control back to the pilot', () => {
  const f = new Flight()
  f.startRunway('takeoff', ground)
  f.loop()
  fly(f, 2, { climb: 1 })
  assert.equal(f.loopAngle, 0)
  assert.equal(f.distance, 0)
  assert.equal(f.onGround, true)
  fly(f, 5, { power: 1, climb: 1, turn: 1 })
  assert.ok(f.onGround && f.speed > 15)
  assert.ok(Math.abs(primary.across(f.x, f.z)) < halfWidth)
  fly(f, 7, { power: 1, climb: 1 })
  assert.ok(!f.onGround && height(f) > 48)
  assert.equal(f.runwayMode, null)
})

test('guided final lands on the pavement, brakes to a stop and permits a fresh departure', () => {
  for (const fps of [30, 60, 120]) {
    const f = new Flight()
    f.startRunway('landing', ground)
    fly(f, 28, {}, fps)
    assert.equal(f.onGround, false)
    fly(f, 3, {}, fps)
    const d = primary.along(f.x, f.z)
    assert.ok(f.onGround && f.speed > 0 && d > 0 && d < 300)
    fly(f, 4, { power: -1 }, fps)
    assert.equal(f.speed, 0)
    assert.match(f.assistance, /Landed/)
    fly(f, 15, { power: 1 }, fps)
    assert.ok(!f.onGround && height(f) > 48)
    assert.equal(f.runwayMode, null)
  }
})

test('both ends of both runways accept low, aligned approaches from free flight', () => {
  for (const r of directions) {
    const f = new Flight()
    Object.assign(f, r.point(-450, 30), { heading: r.heading + 0.15, throttle: 0.3, speed: 36 })
    f.y = runwayHeight(ground, f.x, f.z) + 65
    fly(f, 1)
    assert.equal(f.runwayMode, 'landing')
    assert.ok(f.assistance.startsWith(r.name))
    fly(f, 40)
    assert.ok(f.onGround && f.speed === 0)
    assert.ok(Math.abs(r.across(f.x, f.z)) < 1)
    assert.ok(r.along(f.x, f.z) > 0 && r.along(f.x, f.z) < r.length)
    f.reset()
    assert.equal(f.runwayMode, null)
    assert.equal(f.onGround, false)
  }
})

test('a flyby or go-around keeps the pilot in control', () => {
  for (const [throttle, angle] of [
    [0.8, 0],
    [0.25, Math.PI / 2],
  ]) {
    const f = new Flight()
    Object.assign(f, primary.point(140), { heading: primary.heading + angle, throttle })
    f.y = ground(f.x, f.z) + 60
    fly(f, 1)
    assert.equal(f.runwayMode, null)
  }
  const f = new Flight()
  f.startRunway('landing', ground)
  fly(f, 23)
  fly(f, 1, { climb: 1 })
  fly(f, 14)
  assert.ok(height(f) > 48 && !f.onGround)
  assert.equal(f.runwayMode, null)
})

test('approach lights and padded runway edges are clear of city objects', () => {
  for (const r of directions) {
    for (const d of [-450, 0, r.length / 2]) {
      const { x, z } = r.point(d, halfWidth + 40)
      assert.equal(clearRunway(x, z, 40), true)
      assert.equal(clearRunway(x, z, 0), false)
    }
  }
  assert.equal(clearRunway(0, 0, 50), false)
})

test('pavement, paint, lights and shadow build from the real heightfield', () => {
  const scene = new THREE.Scene()
  const airport = createAirport(scene, ground)
  const f = new Flight()
  f.startRunway('takeoff', ground)
  airport.update(1, f, new THREE.Vector3(0, 1, 0))
  for (const mesh of scene.children) {
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
  }
  const shadow = scene.children.find((o) => o.isMesh && o.material.transparent)
  const lights = scene.children.find((o) => o.isPoints)
  assert.ok(shadow.visible)
  assert.equal(lights.material.uniforms.night.value, 1)
  f.reset()
  airport.update(0, f, new THREE.Vector3(0, 1, 0))
  assert.equal(shadow.visible, false)
})
