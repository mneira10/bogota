import { districtTextures } from './district.ts'
import { createStreetShadows } from './shadows.ts'
import * as THREE from 'three'
import { createAirport } from './airport.ts'
import { clearRunway } from './runway.ts'
import { Streets } from './streets.ts'
import { createRoads } from './roads.ts'
import { createTraffic } from './traffic.ts'
import { createTaxi } from './taxi.ts'
import type { Explorer } from './explore.ts'
import { createAircraft, createHelicopter } from './aircraft.ts'
import { createCity } from './city.ts'
import { createSky } from './sky.ts'
import { makeTerrain } from './terrain.ts'
import { makeElevation, terrainCells } from './geography.ts'
import { approach, Flight } from './flight.ts'

async function read(path: string) {
  const r = await fetch('/world/' + path)
  if (!r.ok) throw Error('Missing ' + path)
  return r.arrayBuffer()
}

export async function loadWorld(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    logarithmicDepthBuffer: true,
    powerPreference: 'high-performance',
  })
  const [heights, buildings, trees, streetData, skyline, texture, survey, relief] = await Promise.all([
    read('elevation.bin'),
    read('buildings.bin'),
    read('trees.bin'),
    read('streets.bin'),
    read('skyline.bin'),
    new THREE.TextureLoader().loadAsync('/world/ground.webp'),
    read('north/ground93.bin').catch(() => undefined),
    Promise.all(
      terrainCells.map(({ id, revision }) =>
        read('patches/' + id + '/terrain.bin?v=' + revision).catch(() => undefined),
      ),
    ),
  ])
  const ground = makeElevation(heights, survey, relief)
  const worker = new Worker(new URL('./blocks.worker.ts', import.meta.url), { type: 'module' })
  worker.postMessage(
    { heights, survey, relief },
    [heights, survey, ...relief].filter((b): b is ArrayBuffer => b !== undefined),
  )
  const scene = new THREE.Scene()
  const streets = new Streets(streetData, clearRunway)
  const camera = new THREE.PerspectiveCamera(52, 1, 0.65, 32000)
  const sky = createSky(scene)
  const shade = createStreetShadows(renderer, scene)
  const district = districtTextures(scene, ground)
  scene.add(makeTerrain(ground, texture, district.uniforms))
  const city = createCity(
    scene,
    ground,
    buildings,
    trees,
    (x, z) => (clearRunway(x, z, 15) ? -100 : streets.clearance(x, z)),
    skyline,
    worker,
    district.uniforms,
  )
  const airport = createAirport(scene, ground)
  const roads = createRoads(scene, streets, ground)
  const traffic = createTraffic(scene, streets, ground, district.lane)
  const taxi = createTaxi()
  scene.add(taxi.model)
  const plane = createAircraft()
  const helicopter = createHelicopter()
  scene.add(plane.model, helicopter.model)
  let pixelRatio = Math.min(devicePixelRatio, 1.6)
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(innerWidth, innerHeight, false)
  }
  resize()
  window.addEventListener('resize', resize)
  const cameraArm = new THREE.Vector3()
  const orbit = new THREE.Euler(0, 0, 0, 'YXZ')
  const look = { yaw: 0, pitch: 0, dragging: false }
  let offset = -0.145
  let chasePitch = 0
  let timeSampled = 0,
    frames = 0
  function fly(flight: Flight, dt: number, time: number, ready: boolean, view: number) {
    const { x, y, z, heading, pitch, bank, loopAngle } = flight
    const rotor = flight.aircraft === 'helicopter'
    const aircraft = rotor ? helicopter : plane
    const cruising = !rotor && !flight.onGround
    aircraft.model.position.set(x, y + (cruising ? Math.sin(time * 1.6) * 0.08 : 0), z)
    aircraft.model.rotation.set(
      cruising ? pitch + loopAngle + 0.022 + Math.sin(time * 1.6) * 0.006 : pitch,
      -heading,
      -bank + (ready ? -0.105 + Math.sin(time * 0.8) * 0.015 : 0),
      'YXZ',
    )
    helicopter.model.visible = rotor && view !== 2
    plane.model.visible = !rotor && view !== 2
    aircraft.animate(time, flight.speed)
    // A hover holds the chosen view until the pilot flies away.
    if (!look.dragging && (!rotor || flight.speed !== 0)) {
      look.yaw = approach(look.yaw, 0, 4, dt)
      look.pitch = approach(look.pitch, 0, 4, dt)
    }
    offset = rotor ? 0 : ready ? -0.145 : approach(offset, 0, 2.5, dt)
    // Look down during a landmark approach to keep low plazas above the wings.
    const remaining = Math.max(0, flight.approachDistance - flight.distance)
    const arrival = THREE.MathUtils.smoothstep(remaining, 0, 450)
    const angle = Math.atan2(360, Math.max(remaining, 610))
    const chase = rotor ? 0.42 + arrival * 0.22 : 0.26 + arrival * (angle - 0.08)
    const elevation = view === 2 ? 0 : view === 1 ? (rotor ? 0.8 : 0.44) : chase
    const follow = rotor ? 0 : view === 2 ? 1 : 0.64
    // Damp the small pitch corrections at the edge of a rooftop in chase
    // views. Pilot view and the aerobatic loop stay locked to the aircraft.
    if (flight.elapsed <= dt || flight.onGround) chasePitch = flight.onGround ? 0 : pitch
    else chasePitch = approach(chasePitch, pitch, 5.5, dt)
    const inclination =
      (flight.onGround ? 0 : (view === 2 ? pitch : chasePitch) * follow + loopAngle) + look.pitch
    orbit.set(inclination - elevation, -heading - offset - look.yaw, -bank * 0.14, 'YXZ')
    const framing = Math.max(1, 1.08 / camera.aspect ** 0.62)
    const distance = view === 2 ? -2 : (view === 1 ? 32 : 19.5) * framing
    cameraArm.set(0, 0, distance).applyEuler(orbit)
    camera.position.copy(aircraft.model.position).add(cameraArm)
    const depression = view === 2 ? 0.065 : elevation - 0.147
    camera.rotation.set(inclination - depression, orbit.y, -bank * (view === 2 ? 0.78 : 0.14), 'YXZ')
  }

  function streetCamera(p: Explorer, dt: number, view: number, night: number) {
    const walking = p.mode === 'walk'
    const car = p.parked ?? p
    const right = Math.cos(car.heading),
      front = Math.sin(car.heading)
    const deck = car.deck ?? 0
    const carSurface = (x: number, z: number) => ground(x, z) + (deck ? streets.deckAt(x, z, deck) : 0)
    const floor = ground(car.x, car.z) + deck
    const pitch = Math.atan(
      (carSurface(car.x + front, car.z - right) - carSurface(car.x - front, car.z + right)) * 0.5,
    )
    const roll = Math.atan(
      (carSurface(car.x + right, car.z + front) - carSurface(car.x - right, car.z - front)) * 0.5,
    )
    taxi.model.position.set(car.x, floor + 0.145, car.z)
    taxi.model.rotation.set(pitch, -car.heading, roll, 'YXZ')
    taxi.model.visible = walking || view !== 2
    taxi.animate(dt, walking ? 0 : p.speed, walking ? 0 : p.steering, p.braking, night)
    if (walking) {
      const bob = Math.sin(p.distance * 4) * Math.min(0.04, Math.abs(p.speed) * 0.017)
      camera.position.set(p.x, p.y + 1.63 + bob, p.z)
      camera.rotation.set(look.pitch, -p.heading, 0, 'YXZ')
      return
    }
    if (!look.dragging) {
      look.yaw = approach(look.yaw, 0, 4, dt)
      look.pitch = approach(look.pitch, 0, 4, dt)
    }
    if (view === 2) {
      camera.position.set(car.x - right * 0.36, p.y + 1.27, car.z - front * 0.36)
      camera.rotation.set(pitch + look.pitch - 0.045, -car.heading - look.yaw, roll * 0.6, 'YXZ')
      return
    }
    const high = view === 1
    const arm = (high ? 13 : 7.85) * Math.max(1, 0.8 / camera.aspect ** 0.47)
    const yaw = car.heading + look.yaw
    const depression = THREE.MathUtils.clamp((high ? 0.56 : 0.28) - pitch * 0.67 - look.pitch, 0.08, 1.3)
    const dx = -Math.sin(yaw) * Math.cos(depression),
      dz = Math.cos(yaw) * Math.cos(depression)
    let distance = arm
    // Bring the camera in before the line of sight passes through a wall.
    for (let k = 2; k < arm; k += 0.52)
      if (
        city.blocked(p.x + dx * k, p.z + dz * k, 0.3) ||
        (!p.deck && k * Math.sin(depression) > 2.8 && streets.deckAt(p.x + dx * k, p.z + dz * k, 6.4) > 5.8)
      ) {
        distance = Math.max(2.2, k - 0.55)
        break
      }
    const x = p.x + dx * distance,
      z = p.z + dz * distance
    camera.position.set(x, Math.max(ground(x, z) + 1.2, p.y + 1.24 + Math.sin(depression) * distance), z)
    camera.rotation.set(-depression + 0.097, -yaw, 0, 'YXZ')
    if (distance < 3.15) taxi.model.visible = false
  }

  function render(
    flight: Flight,
    dt: number,
    time: number,
    ready: boolean,
    view: number,
    hour: number,
    player?: Explorer,
  ) {
    const { x, z } = player ?? flight
    const fov = player
      ? (player.mode === 'walk' ? 74 : 63) + (camera.aspect < 1 ? 9 : 0)
      : camera.aspect < 1
        ? 62
        : 52
    const near = player?.mode === 'walk' ? 0.16 : player ? 0.32 : 0.65
    if (camera.fov !== fov || camera.near !== near) {
      camera.fov = fov
      camera.near = near
      camera.updateProjectionMatrix()
    }
    const lighting = sky(camera, time, hour)
    if (player) {
      plane.model.visible = helicopter.model.visible = false
      streetCamera(player, dt, view, lighting.night)
      offset = 0
    } else {
      taxi.model.visible = false
      fly(flight, dt, time, ready, view)
    }
    const local = !!player || !!flight.runwayMode
    airport.update(lighting.night, player ? undefined : flight, lighting.sunDirection)
    district.update(x, z)
    city.update(x, z, lighting, local)
    roads(
      x,
      z,
      local,
      lighting.night,
      lighting.sunColor,
      player?.mode === 'drive' ? player.heading : undefined,
    )
    traffic.update(x, z, local, dt, player?.parked, player?.deck)
    // Adapt the drawing buffer on high-DPI devices while preserving crisp DOM instruments.
    if (!ready && dt > 0 && pixelRatio > 0.8) {
      timeSampled += dt
      if (++frames === 60) {
        if (timeSampled / frames > 0.036) {
          pixelRatio = Math.max(0.8, pixelRatio * 0.78)
          resize()
        }
        timeSampled = frames = 0
      }
    }
    shade(x, ground(x, z), z, lighting.sunDirection, lighting.night, city.revision, !!player)
    renderer.render(scene, camera)
  }
  return {
    render,
    camera,
    ground,
    streets,
    safeSpeed: traffic.safeSpeed,
    blocked: city.blocked,
    surveyedSurface: district.surface,
    surface(x: number, z: number) {
      const layer = district.surface(x, z)
      return city.surface(x, z) + (layer === 1 ? 0.12 : layer === 2 ? 0.135 : 0)
    },
    obstacle: city.obstacle,
    look,
  }
}

export type World = Awaited<ReturnType<typeof loadWorld>>
