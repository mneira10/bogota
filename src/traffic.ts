import * as THREE from 'three'
import { along, deckHeight, type Street, type Streets } from './streets.ts'
import type { Ground } from './geography.ts'
import { Site, type Point } from './site.ts'
import { approach, clamp } from './flight.ts'

type Vehicle = {
  road: Street
  dir: number
  d: number
  lane: number
  offset: number
  type: number
  speed: number
  target: number
  x: number
  z: number
  heading: number
}
const paint = [0xffc717, 0xe8edf2, 0x347399, 0xaab3b5, 0xae3733, 0x233142]
const bus = paint.length
const glass = 0x223a4b
const tire = 0x1a2025
const ivory = 0xede4d1
const red = 0xe92726
function vehicleModel(type: number) {
  const shell = new Site()
  if (type === bus) {
    // Two rigid sections joined by a ribbed bellows.
    for (const side of [-1, 1]) {
      const z = side * 4.52
      shell.box(0, 0.28, z, 2.52, 2.78, 8.33, red)
      shell.box(0, 1.31, z, 2.56, 1.32, 8.38, glass)
      shell.box(0, 2.64, z, 2.53, 0.13, 8.39, 0x9f1820)
      shell.box(0, 1.04, z, 2.56, 0.12, 8.35, ivory)
      shell.box(0, 3.06, z, 1.68, 0.19, 4.8, 0xb4b8b4)
      for (let t = -3.9; t <= 4; t += 1.3) shell.box(0, 1.3, z + t, 2.58, 1.35, 0.075, tire)
      for (const sidePanel of [-1, 1]) {
        const xx = sidePanel * 1.27
        shell.box(xx, 0.42, z + 2, 0.04, 2.23, 1.35, glass)
        shell.box(xx, 0.42, z + 2, 0.07, 2.23, 0.06, tire)
        for (let i = 0; i < 3; i++)
          shell.box(xx, 0.49 + i * 0.145, z - 1.2 - i * 0.18, 0.04, 0.085, 1.6, ivory)
      }
    }
    for (let i = -3; i <= 3; i++)
      shell.box(0, 0.35, i * 0.117, 2.45, 2.59, 0.115, i % 2 ? 0x4d5863 : 0x6d757a)
    shell.box(0, 2.37, -8.72, 1.94, 0.14, 0.04, 0xffb414)
  } else {
    const color = paint[type]
    // Rounded bumper corners and a curved shoulder along the beltline.
    function ring(w: number, d: number, y: number): Point[] {
      const b = 0.19
      return [
        [-w + b, y, -d],
        [w - b, y, -d],
        [w, y, -d + b],
        [w, y, d - b],
        [w - b, y, d],
        [-w + b, y, d],
        [-w, y, d - b],
        [-w, y, -d + b],
      ]
    }
    const levels = [
      ring(0.84, 2.025, 0.17),
      ring(0.898, 2.11, 0.31),
      ring(0.898, 2.09, 0.7),
      ring(0.85, 1.96, 0.92),
    ]
    for (let j = 1; j < levels.length; j++) {
      const prev = levels[j - 1],
        next = levels[j]
      for (let i = 0; i < 8; i++)
        shell.face(prev[i], next[i], next[(i + 1) % 8], j === 1 ? tire : color, prev[(i + 1) % 8])
    }
    const top = levels[3]
    for (let i = 1; i < 7; i++) shell.face(top[0], top[i], top[i + 1], color)
    shell.box(0, 0.37, -2.11, 0.83, 0.16, 0.03, tire)
    shell.box(0, 0.73, 2.062, 0.91, 0.04, 0.03, 0x939caa)
    // Taper the glasshouse toward the roof.
    for (const side of [-1, 1]) {
      const lo = side * 0.823,
        hi = side * 0.67
      shell.face([lo, 0.92, -1.42], [lo, 0.92, 1.65], [hi, 1.47, 1.12], glass, [hi, 1.47, -0.62])
      shell.box(side * 0.755, 0.91, 0.22, 0.075, 0.59, 0.08, tire, 0, side * 0.25)
      const z = side < 0 ? -1.42 : 1.65,
        t = side < 0 ? -0.62 : 1.12
      shell.face([-0.823, 0.92, z], [0.823, 0.92, z], [0.67, 1.47, t], glass, [-0.67, 1.47, t])
    }
    shell.box(0, 1.46, 0.25, 1.4, 0.077, 1.83, color)
    shell.box(0, 0.31, 2.095, 0.48, 0.17, 0.03, 0xffb70d)
    if (type === 0) {
      shell.box(0, 1.53, -0.1, 0.57, 0.21, 0.34, 0xfff4cb)
      shell.box(0, 1.6, 0.073, 0.39, 0.08, 0.02, tire)
    }
  }
  const isBus = type === bus
  const r = isBus ? 0.48 : 0.315
  for (const sign of [-1, 1]) {
    for (const z of isBus ? [-6.45, -1.6, 6] : [-1.32, 1.32]) {
      // Low-cost octagonal tyres on the sides, with alloy centres.
      for (const [size, color] of [
        [r, tire],
        [r * 0.52, 0x9aa4ae],
      ]) {
        const x = sign * ((isBus ? 1.29 : 0.91) + (size === r ? 0 : 0.015))
        for (let j = 0; j < 8; j++) {
          const a = (j * Math.PI) / 4,
            b = ((j + 1) * Math.PI) / 4
          shell.face(
            [x, r, z],
            [x, r + size * Math.sin(a), z + size * Math.cos(a)],
            [x, r + size * Math.sin(b), z + size * Math.cos(b)],
            color,
          )
        }
      }
    }
    const x = sign * (isBus ? 0.97 : 0.63),
      z = isBus ? 8.7 : 2.11
    shell.box(x, 0.53, -z, 0.33, 0.15, 0.095, 0xfff6bc)
    shell.box(x, 0.57, z, 0.36, 0.16, 0.095, 0xff2922)
  }
  shell.box(0, 0.016, 0, isBus ? 2.4 : 1.78, 0.028, isBus ? 17.3 : 4.15, 0x25242b)
  const mesh = shell.build().children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>
  mesh.material.side = THREE.DoubleSide
  mesh.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      if(diffuseColor.r>.96 && (diffuseColor.b>.43 || diffuseColor.g<.04))
        totalEmissiveRadiance+=diffuseColor.rgb*1.45;
    `,
    )
  }
  return mesh
}

function laneOffset(v: Vehicle) {
  if (v.type === bus) return 0
  if (v.road.oneWay && v.road.half >= 3.5) return v.lane * v.road.half * 0.5
  return v.road.oneWay ? 0 : v.dir * v.road.half * 0.47
}

type Lane = (road: Street, d: number, offset: number) => number
function place(v: Vehicle, adjust?: Lane, dt?: number) {
  const original = laneOffset(v)
  const lane = adjust?.(v.road, v.d, original) ?? original
  v.offset = dt === undefined ? lane : approach(v.offset, lane, 4, dt)
  const point = along(v.road, v.d, v.offset)
  v.x = point.x
  v.z = point.z
}

export class Traffic {
  private adjust?: Lane
  constructor(adjust?: Lane) {
    this.adjust = adjust
  }
  vehicles: Vehicle[] = []
  private lastX = Infinity
  private lastZ = Infinity
  private streetLevel = false
  private seed = 7243
  private refill = 0
  private random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  private populate(streets: Streets, x: number, z: number, local: boolean) {
    const range = local ? 580 : 1380
    const reset = Math.hypot(x - this.lastX, z - this.lastZ) > range * 0.8 || local !== this.streetLevel
    this.lastX = x
    this.lastZ = z
    this.streetLevel = local
    if (reset) this.vehicles = []
    const pool = [...streets.nearby(x, z, range)].filter((s) => s.length > 13 && (s.half >= 3.5 || s.bus))
    const distance = (s: Street) =>
      (s.x + s.dx * s.length * 0.5 - x) ** 2 + (s.z + s.dz * s.length * 0.5 - z) ** 2
    pool.sort((a, b) => distance(a) - distance(b))
    const occupied = new Map<number, Vehicle[]>()
    const add = (v: Vehicle) => {
      if (!occupied.has(v.road.id)) occupied.set(v.road.id, [])
      occupied.get(v.road.id)!.push(v)
    }
    for (const v of this.vehicles) add(v)
    for (const road of pool) {
      const close = distance(road) < 230 ** 2
      if (!reset && close) continue
      if (this.vehicles.length >= (local ? 230 : 545)) break
      const spacing = road.bus ? 146 : road.half >= 4.5 ? 45 : 108
      for (let d = this.random() * spacing; d < road.length; d += spacing) {
        const dir = road.oneWay || this.random() < 0.5 ? 1 : -1
        const lane = this.random() < 0.5 ? 1 : -1
        const type = road.bus
          ? bus
          : this.random() < 0.25
            ? 0
            : 1 + Math.floor(this.random() * (paint.length - 1))
        const target = (road.bus ? 10 : road.half >= 4.5 ? 11 : 6) + this.random() * 4
        const v = {
          road,
          dir,
          d,
          lane,
          offset: 0,
          type,
          target,
          speed: target,
          x: 0,
          z: 0,
          heading: Math.atan2(road.dx * dir, -road.dz * dir),
        }
        place(v, this.adjust)
        if (occupied.get(road.id)?.some((other) => Math.abs(d - other.d) < spacing * 0.62)) continue
        if (Math.hypot(v.x - x, v.z - z) < (road.bus ? 14 : 11)) continue
        this.vehicles.push(v)
        add(v)
      }
    }
  }

  // Match the speed of traffic directly ahead. Crossing lanes are kept
  // independent at intersections and overpasses.
  safeSpeed(x: number, z: number, heading: number, deck = 0) {
    const dx = Math.sin(heading),
      dz = -Math.cos(heading)
    let limit = Infinity
    for (const v of this.vehicles) {
      const u = v.x - x,
        w = v.z - z
      const ahead = u * dx + w * dz
      if (
        Math.abs(deckHeight(v.road, v.d) - deck) > 3 ||
        ahead <= 0 ||
        ahead > 50 ||
        Math.abs(u * dz - w * dx) > 1.88 ||
        Math.cos(v.heading - heading) < 0.77
      )
        continue
      const room = Math.max(0, ahead - (v.type === bus ? 12 : 5.5))
      limit = Math.min(limit, Math.sqrt(v.speed ** 2 + 13 * room), v.speed + room * 0.92)
    }
    return limit
  }

  step(
    streets: Streets,
    x: number,
    z: number,
    local: boolean,
    dt: number,
    parked?: { x: number; z: number; deck?: number },
    deck = 0,
  ) {
    this.refill -= dt
    if (local !== this.streetLevel || Math.hypot(x - this.lastX, z - this.lastZ) > 130 || this.refill <= 0) {
      this.populate(streets, x, z, local)
      this.refill = 6
    }
    const bins = new Map<number, Vehicle[]>()
    const key = (x: number, z: number) => Math.floor(x / 24) * 2048 + Math.floor(z / 24)
    for (const v of this.vehicles) {
      const k = key(v.x, v.z)
      if (!bins.has(k)) bins.set(k, [])
      bins.get(k)!.push(v)
    }
    let n = 0
    for (const v of this.vehicles) {
      if (Math.hypot(v.x - x, v.z - z) > (local ? 730 : 1630)) continue
      let pace = v.target
      const dx = v.road.dx * v.dir,
        dz = v.road.dz * v.dir
      function brake(px: number, pz: number, clearance: number) {
        const u = px - v.x,
          w = pz - v.z
        const d = u * dx + w * dz
        if (d > 0 && d < 24 && Math.abs(u * dz - w * dx) < 1.87)
          pace = Math.min(pace, Math.max(0, (d - clearance) * 1.55))
      }
      const gap = v.type === bus ? 10 : 3
      if (local) {
        const elevation = deckHeight(v.road, v.d)
        if (Math.abs(deck - elevation) < 3) brake(x, z, gap + 2)
        if (parked && Math.abs((parked.deck ?? 0) - elevation) < 3) brake(parked.x, parked.z, gap + 2)
      }
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const others = bins.get(key(v.x + i * 24, v.z + j * 24))
          if (others)
            for (const other of others)
              if (
                v !== other &&
                (other.type === bus) === (v.type === bus) &&
                Math.abs(deckHeight(other.road, other.d) - deckHeight(v.road, v.d)) < 3 &&
                Math.cos(other.heading - v.heading) > 0.65
              )
                brake(other.x, other.z, gap + (other.type === bus ? 9 : 2.3))
        }
      v.speed = approach(v.speed, pace, pace < v.speed ? 8 : 2, dt)
      v.d += v.speed * dt * v.dir
      if (v.d > v.road.length || v.d < 0) {
        const next = streets.continuation(v.road, v.dir)
        if (!next) continue
        const overrun = v.d < 0 ? -v.d : v.d - v.road.length
        v.road = next.road
        v.dir = next.dir
        v.d = v.dir === 1 ? overrun : v.road.length - overrun
      }
      const angle = Math.atan2(v.road.dx * v.dir, -v.road.dz * v.dir) - v.heading
      v.heading += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * 9))
      place(v, this.adjust, dt)
      this.vehicles[n++] = v
    }
    this.vehicles.length = n
  }
}

export function createTraffic(scene: THREE.Scene, streets: Streets, ground: Ground, adjust?: Lane) {
  const traffic = new Traffic(adjust)
  const batches = Array.from({ length: bus + 1 }, (_, type) => {
    const { geometry, material } = vehicleModel(type)
    const batch = new THREE.InstancedMesh(geometry, material, 600)
    batch.frustumCulled = false
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    scene.add(batch)
    return batch
  })
  const matrix = new THREE.Matrix4(),
    euler = new THREE.Euler(0, 0, 0, 'YXZ')
  function update(
    x: number,
    z: number,
    local: boolean,
    dt: number,
    parked?: { x: number; z: number; deck?: number },
    deck = 0,
  ) {
    traffic.step(streets, x, z, local, dt, parked, deck)
    for (const b of batches) b.count = 0
    for (const v of traffic.vehicles) {
      const batch = batches[v.type]
      const fx = Math.sin(v.heading),
        fz = -Math.cos(v.heading)
      const h = ground(v.x, v.z) + deckHeight(v.road, v.d)
      const pitch = clamp(
        (ground(v.x + fx * 2, v.z + fz * 2) +
          deckHeight(v.road, clamp(v.d + v.dir * 2, 0, v.road.length)) -
          h) *
          0.5,
        -0.45,
        0.45,
      )
      matrix.makeRotationFromEuler(euler.set(pitch, -v.heading, 0))
      matrix.setPosition(v.x, h + 0.14, v.z)
      batch.setMatrixAt(batch.count++, matrix)
    }
    for (const b of batches) b.instanceMatrix.needsUpdate = true
  }
  return { update, safeSpeed: traffic.safeSpeed.bind(traffic) }
}
