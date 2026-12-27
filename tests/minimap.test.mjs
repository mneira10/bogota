import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { start } from '../src/flight.ts'
import { sites } from '../src/geography.ts'
import { locateStreet, shortStreet, streetLabels } from '../src/minimap.ts'
import { clearRunway } from '../src/runway.ts'
import { distanceTo, Streets } from '../src/streets.ts'

const carrera = {
  name: 'Carrera 7',
  x: 0,
  z: -80,
  dx: 0,
  dz: 1,
  length: 160,
  half: 3.5,
  bus: false,
}
const calle = { ...carrera, name: 'Calle 72', x: -80, z: 0, dx: 1, dz: 0 }
const network = (...roads) => ({
  nearby: (x, z, radius) => roads.filter((s) => distanceTo(s, x, z) <= radius),
})

test('driving through a junction preserves the street until the taxi turns', () => {
  const junction = network(calle, carrera)
  const pose = { x: 2, z: 0, heading: 0 }
  assert.equal(locateStreet(junction, pose, 'drive', carrera.name).name, carrera.name)
  assert.equal(
    locateStreet(junction, { ...pose, heading: Math.PI / 2 }, 'drive', carrera.name).name,
    calle.name,
  )
  assert.equal(locateStreet(junction, { ...pose, heading: Math.PI }, 'drive').name, carrera.name)
})

test('the caption skips busways and unnamed lanes and distinguishes nearby roads from pavement', () => {
  const roads = network({ ...calle, bus: true }, { ...calle, name: '' }, carrera)
  const pose = { x: 6, z: 0, heading: Math.PI / 2 }
  assert.deepEqual(locateStreet(roads, pose, 'walk'), { name: carrera.name, road: carrera, near: false })
  assert.equal(locateStreet(roads, { ...pose, x: 18 }, 'walk').near, true)
  const farther = { ...pose, x: 55 }
  assert.deepEqual(locateStreet(roads, farther, 'walk', carrera.name), { name: 'Bogotá' })
  assert.equal(locateStreet(roads, farther, 'fly').road, carrera)
})

test('the Bogotá network identifies the road below the aircraft and the plaza off the street', () => {
  const roads = new Streets(readFileSync('public/world/streets.bin').buffer, clearRunway)
  assert.equal(locateStreet(roads, start, 'fly').name, 'Avenida Carrera 24')
  const plaza = sites.find((site) => site.id === 'usaquen')
  assert.deepEqual(locateStreet(roads, { ...plaza, heading: 0 }, 'walk'), { name: 'Plaza de Usaquén' })
})

test('nearby labels stay inside the circle, skip pins and never repeat the current street', () => {
  const center = { x: 0, z: 0 }
  const north = { ...calle, z: -30, name: 'Calle 119' }
  const south = { ...calle, z: 30, name: 'Calle 118', x: 80, dx: -1 }
  const roads = [
    north,
    south,
    { ...north, z: -24 },
    { ...carrera, x: -32 },
    { ...calle, z: 40, name: 'Very long road name' },
  ]
  const labels = (pins) => streetLabels(roads, carrera.name, center, 55, 110, pins, (s) => s.length * 5)
  assert.deepEqual(
    labels([]).map((l) => l.text),
    ['Cl. 119', 'Cl. 118'],
  )
  const visible = labels([{ x: 0, y: -30, r: 4 }])
  assert.deepEqual(
    visible.map((l) => l.text),
    ['Cl. 118'],
  )
  assert.equal(visible[0].angle, 0)
  assert.equal(shortStreet('Carrera 6A'), 'Cra. 6A')
  assert.notEqual(shortStreet('Avenida Carrera 68'), shortStreet('Avenida Calle 68'))
})
