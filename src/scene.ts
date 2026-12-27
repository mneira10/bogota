import * as THREE from 'three'
import { createAircraft } from './aircraft.ts'
import { createCity } from './city.ts'
import { createSky } from './sky.ts'
import { makeTerrain } from './terrain.ts'
import { makeElevation } from './geography.ts'
import { approach, Flight } from './flight.ts'

async function read(path: string) {
  const r = await fetch('/world/' + path)
  if (!r.ok) throw Error('Missing ' + path)
  return r.arrayBuffer()
}

export async function loadWorld(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  const [heights, buildings, trees, texture] = await Promise.all([
    read('elevation.bin'),
    read('buildings.bin'),
    read('trees.bin'),
    new THREE.TextureLoader().loadAsync('/world/ground.webp'),
  ])
  const ground = makeElevation(heights)
  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(0xb1d5e6, 0.000217)
  scene.background = new THREE.Color(0xb1d5e6)
  const camera = new THREE.PerspectiveCamera(52, 1, 0.65, 32000)
  const sky = createSky(scene)
  scene.add(makeTerrain(ground, texture))
  const city = createCity(scene, ground, buildings, trees)
  const aircraft = createAircraft()
  scene.add(aircraft.model)
  const sun = new THREE.DirectionalLight(0xffefda, 2.75)
  sun.position.set(-0.72, 0.95, -0.62)
  scene.add(sun, new THREE.HemisphereLight(0xdcecff, 0xf5cdf0, 1.54))
  let pixelRatio = Math.min(devicePixelRatio, 1.6)
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.fov = camera.aspect < 1 ? 62 : 52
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
  let timeSampled = 0,
    frames = 0
  function render(flight: Flight, dt: number, time: number, ready: boolean, view: number) {
    const { x, y, z, heading, pitch, bank, loopAngle } = flight
    aircraft.model.position.set(x, y + Math.sin(time * 1.6) * 0.08, z)
    aircraft.model.rotation.set(
      pitch + loopAngle + 0.022 + Math.sin(time * 1.6) * 0.006,
      -heading,
      -bank + (ready ? -0.105 + Math.sin(time * 0.8) * 0.015 : 0),
      'YXZ',
    )
    aircraft.model.visible = view !== 2
    aircraft.animate(time, flight.speed)
    city.update(x, z)
    if (!look.dragging) {
      look.yaw = approach(look.yaw, 0, 4, dt)
      look.pitch = approach(look.pitch, 0, 4, dt)
    }
    offset = ready ? -0.145 : approach(offset, 0, 2.5, dt)
    // Look down during a landmark approach to keep low plazas above the wings.
    const remaining = Math.max(0, flight.approachDistance - flight.distance)
    const arrival = THREE.MathUtils.smoothstep(remaining, 0, 450)
    const angle = Math.atan2(360, Math.max(remaining, 610))
    const elevation = view === 2 ? 0 : view === 1 ? 0.44 : 0.26 + arrival * (angle - 0.08)
    const follow = view === 2 ? 1 : 0.64
    const inclination = pitch * follow + loopAngle + look.pitch
    orbit.set(inclination - elevation, -heading - offset - look.yaw, -bank * 0.14, 'YXZ')
    const framing = Math.max(1, 1.08 / camera.aspect ** 0.62)
    const distance = view === 2 ? -2 : (view === 1 ? 32 : 19.5) * framing
    cameraArm.set(0, 0, distance).applyEuler(orbit)
    camera.position.copy(aircraft.model.position).add(cameraArm)
    const depression = view === 2 ? 0.065 : elevation - 0.147
    camera.rotation.set(inclination - depression, orbit.y, -bank * (view === 2 ? 0.78 : 0.14), 'YXZ')
    sky(camera, time)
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
    renderer.render(scene, camera)
  }
  return { render, camera, ground, obstacle: city.obstacle, look }
}

export type World = Awaited<ReturnType<typeof loadWorld>>
