import * as THREE from 'three'
import { bakeBlock, buildBlock, storeys } from '../blocks.ts'
import { fitPark, parque93 } from '../park93.ts'
import { Site } from '../site.ts'
import { roadMesh } from '../roads.ts'
import { Streets, along } from '../streets.ts'
import { half, inside, local, park, radius, survey, world, type District } from './district.ts'
import type { Palette } from './paint.ts'
import { rooftops, salvioRoof } from './roofs.ts'
import { foundation, type Ground } from '../geography.ts'

function base(ground: Ground, paint: Palette) {
  const { x, z, stride, step } = survey
  const size = step * (stride - 1)
  const grid = new THREE.PlaneGeometry(size, size, stride - 1, stride - 1)
  const p = grid.attributes.position
  for (let i = 0; i < p.count; i++) {
    const a = x + (i % stride) * step,
      b = z + Math.floor(i / stride) * step
    p.setXYZ(i, a, ground(a, b), b)
  }
  grid.computeVertexNormals()
  const terrain = new THREE.Mesh(grid, paint.ground)
  const edge = new Site()
  const bottom = ground(park.x, park.z) - 14
  // Follow the surveyed relief down to the flat base of the model.
  for (const k of [-1, 1]) {
    for (let t = -half; t < half; t++) {
      for (const vertical of [true, false]) {
        const point = (d: number) => (vertical ? world(k * half, k * d) : world(-k * d, k * half))
        const a = point(t),
          b = point(t + 1)
        edge.face([a.x, bottom, a.z], [a.x, ground(a.x, a.z), a.z], [b.x, ground(b.x, b.z), b.z], 0xbb7753, [
          b.x,
          bottom,
          b.z,
        ])
      }
    }
  }
  edge.box(park.x, bottom - 1, park.z, half * 2 + 1, 1.1, half * 2 + 1, 0xe0aa6a, park.rotation)
  edge.box(park.x, bottom - 5, park.z, half * 2, 4, half * 2, 0x825043, park.rotation)
  const rim = edge.build().children[0] as THREE.Mesh
  rim.material = paint.solid
  terrain.add(rim)
  return terrain
}

// Batch the little repeated shapes (taxis, roof fittings, leaves, people)
// separately from the simulator's site mesh, without cloning their vertices.
function pieces(shape: THREE.BufferGeometry, material: THREE.Material) {
  const transforms: number[] = [],
    colors: number[] = []
  const m = new THREE.Matrix4(),
    size = new THREE.Vector3(),
    color = new THREE.Color()
  function add(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: number,
    yaw = 0,
    roll = 0,
  ) {
    m.makeRotationFromEuler(new THREE.Euler(0, yaw, roll, 'YXZ'))
      .scale(size.set(w, h, d))
      .setPosition(x, y, z)
    m.toArray(transforms, transforms.length)
    color.setHex(tint).toArray(colors, colors.length)
  }
  function mesh() {
    const model = new THREE.InstancedMesh(shape, material, transforms.length / 16)
    model.instanceMatrix.array.set(transforms)
    model.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(colors), 3)
    return model
  }
  return { add, mesh }
}

export function neighborhoodModel(data: District, ground: Ground, paint: Palette) {
  const scene = new THREE.Scene()
  const boxes = pieces(new THREE.BoxGeometry(), paint.trim)
  const clusters = pieces(new THREE.DodecahedronGeometry(1), paint.trim)
  const box = boxes.add,
    leaf = clusters.add
  let seed = 9312
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const choose = <T>(a: T[]) => a[Math.floor(random() * a.length)]
  const blocks = data.tiles.map(({ id, values }) => {
    const tile = Int16Array.from(values)
    const baked = bakeBlock(tile, ground, id, inside)
    const block = buildBlock(tile, baked)
    rooftops(baked, box, leaf)
    if (id === 10693) {
      for (let i = 0; i < baked.extents.length; i += 6) {
        const [x0, z0, x1, z1, start] = baked.extents.subarray(i, i + 5)
        if (start === 995)
          salvioRoof(foundation(ground, x0, z0, x1, z1).base + storeys(tile[start] & 255), box)
      }
    }
    scene.add(new THREE.Mesh(block.geometry, paint.block))
    if (block.trim) {
      block.trim.material = paint.trim
      scene.add(block.trim)
    }
    return block
  })
  const network = new Streets(Uint8Array.from(data.streets).buffer)
  const road = roadMesh(network.edges, ground, true, network)
  road.material = paint.road
  scene.add(road, base(ground, paint))

  const foliage = [
    [0x2b654c, 0x498651, 0x75aa53, 0xa7cb59],
    [0x266154, 0x358464, 0x50a367, 0x82bd68],
    [0x586e36, 0x77973e, 0x9db949, 0xc6d966],
    [0x315845, 0x417646, 0x628f47, 0x94b64a],
  ]
  const flowers = [0x885070, 0xbc6382, 0xe88999, 0xffb3b1]
  function tree(x: number, z: number, h: number, bloom = false) {
    const y = ground(x, z)
    const r = h * (0.26 + random() * 0.065)
    const greens = bloom ? flowers : choose(foliage)
    box(x, y + h * 0.3, z, h * 0.042, h * 0.6, h * 0.042, 0x73523a)
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + z
      box(
        x + Math.cos(a) * r * 0.27,
        y + h * 0.35,
        z - Math.sin(a) * r * 0.27,
        r * 1.07,
        h * 0.024,
        h * 0.022,
        0x6e4a35,
        a,
        1.03,
      )
    }
    leaf(x, y + h * 0.6, z, r, r * 0.93, r, greens[0], random() * 6)
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4 + x
      const distance = r * (0.8 - i * 0.046)
      const dx = Math.cos(a) * distance,
        dz = -Math.sin(a) * distance
      const scale = r * (0.51 + random() * 0.27)
      const v = y + h * (0.48 + i * 0.045)
      if (i % 2 === 0) {
        leaf(
          x + dx * 1.52,
          v + scale * 0.43,
          z + dz * 1.52,
          scale * 0.63,
          scale * 0.6,
          scale * 0.63,
          greens[2 + Math.floor(i / 8)],
          a,
        )
      }
      leaf(
        x + dx,
        v,
        z + dz,
        scale,
        scale * (0.84 + random() * 0.46),
        scale,
        greens[1 + Math.floor(i / 4)],
        a,
      )
    }
  }
  function person(x: number, z: number, yaw: number, lift: number) {
    const y = ground(x, z) + lift
    const shirt = choose([0xe45436, 0xffbc29, 0x44888f, 0xededdf, 0x365b87, 0xa14338])
    for (const k of [-1, 1])
      box(
        x + k * 0.13 * Math.cos(yaw),
        y + 0.36,
        z - k * 0.13 * Math.sin(yaw),
        0.18,
        0.73,
        0.21,
        0x334457,
        yaw,
        k * 0.14,
      )
    box(x, y + 1, z, 0.48, 0.72, 0.35, shirt, yaw)
    leaf(x, y + 1.54, z, 0.215, 0.25, 0.215, 0xc68656)
    leaf(x, y + 1.69, z, 0.24, 0.155, 0.24, choose([0x483022, 0x302829, 0xffdf99]))
  }
  const site = new Site()
  parque93(site, (_, u, v, h) => {
    const { x, z } = world(u, v)
    tree(x, z, h, u === -56 || u === 39 || u === -32 || u === 75)
  })
  // Canvas parasols on the wider terraces and a row of planters
  // beside the café awnings. Foot heights follow the sloping sidewalk.
  for (const [u, v, color] of [
    [-81, 54, 0xcf4933],
    [-76, 54, 0xf9cd7b],
    [-71, 54, 0xcf4933],
    [96, 12, 0x266353],
    [96, 17, 0xf9d79d],
    [96, 22, 0x266353],
    [16, 51, 0xf7ce7d],
    [21, 51, 0xe26a3a],
  ]) {
    const { x, z } = world(u, v)
    const y = ground(x, z)
    box(x, y + 1.45, z, 0.1, 2.9, 0.1, 0x503e36)
    site.round(u, 2.65, v, 1.96, 0.07, 0.76, color, 8)
    site.round(u, 0.9, v, 0.93, 0.93, 0.15, 0xb26c3e, 10)
    for (const k of [-1, 1]) {
      box(x + k * 1.22, y + 0.52, z, 0.56, 0.16, 0.61, 0x94533e)
      box(x + k * 1.51, y + 0.61, z, 0.12, 0.62, 0.61, 0x794b39)
      box(x + k * 1.22, y + 0.23, z, 0.22, 0.48, 0.21, 0x4e473c)
    }
  }
  for (const u of [-40, -34, -30, -26, -17, -13, -9, -5]) {
    const { x, z } = world(u, 50)
    const y = ground(x, z)
    box(x, y + 0.35, z, 2.5, 0.8, 0.95, 0xb86a41, park.rotation)
    for (const k of [-1, 0, 1]) {
      const p = world(u + k * 0.74, 50)
      leaf(p.x, y + 0.95, p.z, 0.58, 0.54, 0.51, k ? 0x688a3c : 0x84a74d)
    }
  }
  const parkMesh = site.build().children[0] as THREE.Mesh
  parkMesh.material = paint.park
  fitPark(park, parkMesh.geometry, site.sprays, ground)
  const y = ground(park.x, park.z)
  parkMesh.position.set(park.x, y, park.z)
  parkMesh.rotation.y = park.rotation
  scene.add(parkMesh)
  for (let i = 0; i < site.sprays.length; i += 14) {
    const { x, z } = world(site.sprays[i], site.sprays[i + 2])
    const v = site.sprays[i + 1] + y
    leaf(x, v, z, 0.34, 0.34, 0.34, 0x5d883e)
    leaf(x, v + 0.29, z, 0.19, 0.17, 0.19, choose([0xffc630, 0xfff6aa, 0xee5c30, 0xf38834]))
  }
  for (let i = 0; i < 42; i++) {
    const { x, z } = world(random() * 144 - 72, choose([-9.7, 9.7, -34.7, 34.7]) + random() - 0.5)
    person(x, z, park.rotation, 0.33)
  }

  // Small picnic groups on the central lawn.
  for (const [u, v, tint] of [
    [-34, -2, 0xe46942],
    [-14, 4, 0xe9b94b],
    [32, -4, 0xdf7258],
  ]) {
    const { x, z } = world(u, v)
    const y = ground(x, z)
    box(x, y + 0.33, z, 3.1, 0.08, 2.1, tint, park.rotation + 0.22)
    for (const k of [-1, 1]) {
      box(x + k * 0.87, y + 0.67, z, 0.56, 0.7, 0.46, k < 0 ? 0xffe4b2 : 0x477487)
      leaf(x + k * 0.87, y + 1.16, z, 0.23, 0.24, 0.23, 0x8e5c41)
    }
  }

  function vehicle(x: number, z: number, y: number, yaw: number) {
    const body = choose([0xffbc0e, 0xffc40c, 0xf1eee4, 0xe95e44, 0x467995, 0x464c5c, 0x9bb6bf])
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const car = (u: number, v: number, d: number, w: number, h: number, l: number, color: number) =>
      box(x + u * c + d * s, y + v, z - u * s + d * c, w, h, l, color, yaw)
    car(0, 0.59, 0, 4.08, 0.7, 1.79, body)
    car(0, 1.12, 0, 2.56, 0.53, 1.61, 0x2a4d5b)
    car(0, 1.42, 0, 2.24, 0.17, 1.59, body)
    if (body === 0xffbc0e || body === 0xffc40c) car(0, 1.62, 0, 0.32, 0.29, 0.83, 0xfff6da)
    for (const a of [-1, 1]) {
      car(a * 1.35, 0.31, 0, 0.66, 0.55, 1.87, 0x243439)
      car(a * 2.04, 0.73, 0.53, 0.07, 0.2, 0.47, 0xfff2c3)
    }
  }

  // The open parking lot between Portobelo and Carrera 13.
  for (const u of [-83, -64, -55, -41]) {
    for (let v = -124; v < -91; v += 2.85) {
      if (random() > 0.63) continue
      const { x, z } = world(u, v)
      vehicle(x, z, ground(x, z) + 0.06, park.rotation)
    }
  }
  const vacant = (x: number, z: number, r: number) => {
    const { u, v } = local(x, z)
    return (
      (Math.abs(u) > 88 || Math.abs(v) > 41) &&
      radius(x, z) < half - r &&
      !blocks.some((b) => b.blocked(x, z, r))
    )
  }
  for (const [x, z] of data.trees) {
    if (vacant(x, z, 2) && network.clearance(x, z) > 0.5) tree(x, z, 9 + random() * 5)
  }
  for (const s of network.edges) {
    const yaw = -Math.atan2(s.dz, s.dx)
    for (const k of [-1, 1]) {
      for (let t = 9 + random() * 6; t < s.length - 8; t += 11 + random() * 8) {
        const { x, z } = along(s, t, k * (s.half + 1.7))
        if (!vacant(x, z, 1.6) || network.clearance(x, z) < 1) continue
        if (random() < 0.66) tree(x, z, 6 + random() * 5, random() < 0.075)
        else person(x, z, yaw, 0.12)
      }
      for (let t = 11 + random() * 14; t < s.length - 9; t += 9 + random() * 25) {
        const { x, z } = along(s, t, k * s.half * 0.48)
        if (radius(x, z) > half - 3 || network.clearance(x, z, s) < 3) continue
        const y = ground(x, z) + 0.15
        vehicle(x, z, y, yaw)
      }
    }
  }
  // Stoplights at the four park crossings.
  for (const u of [-88.7, 85.4]) {
    for (const v of [-40.1, 38.4]) {
      const { x, z } = world(u, v)
      const y = ground(x, z)
      box(x, y + 2.42, z, 0.18, 4.84, 0.18, 0x414c46)
      box(x, y + 4.22, z, 0.48, 1.5, 0.57, 0x283d40, park.rotation)
      for (let i = 0; i < 3; i++) {
        const active = i === (v > 0 ? 0 : 2)
        box(
          x,
          y + 4.66 - i * 0.44,
          z,
          0.53,
          0.32,
          0.33,
          active ? (i === 0 ? 0xf55b31 : 0x38e298) : 0x52625b,
          park.rotation,
        )
      }
    }
  }
  // Plant the open margins left where the crop crosses a parcel.
  for (const k of [-1, 1]) {
    for (let t = -238; t < 240; t += 10 + random() * 9) {
      for (const [u, v] of [
        [t, k * 241],
        [k * 241, t],
      ]) {
        const { x, z } = world(u, v)
        if (vacant(x, z, 4) && network.clearance(x, z) > 3) tree(x, z, 6 + random() * 5)
      }
    }
  }
  scene.add(boxes.mesh(), clusters.mesh())
  return scene
}
