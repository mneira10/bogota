import { fitPark, parkFootings } from './park93.ts'
import { parkLeaves } from './parkTrees.ts'
import { casterLayer } from './shadows.ts'
import * as THREE from 'three'
import { type Ground, type Site, sites, footprintOf, foundation } from './geography.ts'
import { createDistricts, blockAt } from './blocks.ts'
import { createLandmark } from './landmarks.ts'
import { tower, nearbyTower, tree, nearbyTree, materials, type CityLight } from './architecture.ts'

const footprints = sites.map(footprintOf)
const paint = [
  '#c3724d',
  '#de9868',
  '#d48762',
  '#f1d6a7',
  '#e6ad81',
  '#b76d4a',
  '#e4dad0',
  '#e59b6c',
  '#eedec3',
  '#d79569',
]
const highrise = ['#d7e2df', '#ecddca', '#d5d3c2', '#be7859', '#98b3b9', '#e8d9bd', '#e9b49a']
const leaves = ['#4a823f', '#73a54d', '#377561', '#70a34a', '#508544']
const matrix = new THREE.Matrix4()
const color = new THREE.Color()
const scale = new THREE.Vector3()
type Batch = {
  key: number
  x: number
  z: number
  mesh: THREE.InstancedMesh
  range: number
  tileSize: number
  isTree: boolean
}
type Clearance = (x: number, z: number) => number

// Fit the nearest façade to the road, keeping the rear wall in place.
// The gradient of the signed street distance gives the local road normal.
function fitLot(x: number, z: number, w: number, d: number, angle: number, clearance: Clearance) {
  const gap = clearance(x, z)
  if (gap < 3.5) return
  const verge = 1.65
  if (gap < Math.hypot(w, d) * 0.5 + verge || Math.max(w, d) > 50) {
    const originalX = x,
      originalZ = z
    if (gap < 34) {
      const dx = (clearance(x + 0.5, z) - gap) * 2,
        dz = (clearance(x, z + 0.5) - gap) * 2
      // The smallest lots are generated from a city grid. Align them with the actual frontage.
      if (w === 18 && d === 18 && Number.isFinite(dx + dz)) angle = Math.atan2(-dx, dz)
      const c = Math.cos(angle),
        s = Math.sin(angle)
      const u = dx * c + dz * s,
        v = dz * c - dx * s
      const clip = 0.5 * (Math.abs(u) * w + Math.abs(v) * d) + verge - gap
      if (clip > 0 && Number.isFinite(clip)) {
        if (Math.abs(u) > Math.abs(v)) {
          const amount = Math.min(w - 4, clip / Math.abs(u))
          w -= amount
          x += 0.5 * amount * Math.sign(u) * c
          z += 0.5 * amount * Math.sign(u) * s
        } else {
          const amount = Math.min(d - 4, clip / Math.abs(v))
          d -= amount
          x -= 0.5 * amount * Math.sign(v) * s
          z += 0.5 * amount * Math.sign(v) * c
        }
      }
    }
    // Check the other streets on corner plots. Long industrial walls need
    // samples between corners as well. Fall back to a smaller centred lot.
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const spacing = Math.max(w, d) > 24 ? 5.8 : 24
    const nx = Math.ceil(w / spacing),
      nz = Math.ceil(d / spacing)
    let fits = (x === originalX && z === originalZ) || clearance(x, z) >= Math.min(w, d) * 0.5 + 0.9
    for (let side = -0.5; side <= 0.5 && fits; side++) {
      for (let j = 0; j < nx && fits; j++) {
        const u = side * w * (1 - (2 * j) / nx),
          v = side * d
        fits = clearance(x + u * c - v * s, z + u * s + v * c) >= 0.9
      }
      for (let j = 0; j < nz && fits; j++) {
        const u = -side * w,
          v = side * d * (1 - (2 * j) / nz)
        fits = clearance(x + u * c - v * s, z + u * s + v * c) >= 0.9
      }
    }
    if (!fits) {
      x = originalX
      z = originalZ
      const factor = Math.min(1, (2 * (Math.min(gap, 34) - 1)) / Math.hypot(w, d))
      w *= factor
      d *= factor
      if (Math.min(w, d) < 3.4) return
    }
  }
  return { x, z, w, d, angle }
}

// Share six packed floats per trunk / oriented footprint with a coarse
// index. Pedestrian and car checks only visit the occupied 64 m cells.
function collisionIndex(capacity: number, replaced: (key: number) => boolean) {
  const tile = new Int32Array(capacity)
  const shapes = new Float32Array(capacity * 6)
  const cells = new Map<number, number[]>()
  let n = 0
  function add(x: number, z: number, w: number, d: number, angle: number, key = 30000) {
    tile[n / 6] = key
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const a = Math.abs(c) * w + Math.abs(s) * d
    const b = Math.abs(s) * w + Math.abs(c) * d
    const start = n
    shapes[n++] = x
    shapes[n++] = z
    shapes[n++] = w
    shapes[n++] = d
    shapes[n++] = c
    shapes[n++] = s
    for (let i = Math.floor((x - a) / 64); i <= Math.floor((x + a) / 64); i++)
      for (let j = Math.floor((z - b) / 64); j <= Math.floor((z + b) / 64); j++) {
        const key = i * 1024 + j
        const bucket = cells.get(key)
        if (bucket) bucket.push(start)
        else cells.set(key, [start])
      }
  }
  function blocked(x: number, z: number, radius: number) {
    for (let i = Math.floor((x - radius) / 64); i <= Math.floor((x + radius) / 64); i++)
      for (let j = Math.floor((z - radius) / 64); j <= Math.floor((z + radius) / 64); j++) {
        const bucket = cells.get(i * 1024 + j)
        if (!bucket) continue
        for (const k of bucket) {
          if (replaced(tile[k / 6])) continue
          const dx = x - shapes[k],
            dz = z - shapes[k + 1],
            c = shapes[k + 4],
            s = shapes[k + 5]
          const u = Math.max(0, Math.abs(dx * c + dz * s) - shapes[k + 2])
          const v = Math.max(0, Math.abs(dz * c - dx * s) - shapes[k + 3])
          if (u * u + v * v <= radius * radius) return true
        }
      }
    return false
  }
  return { add, blocked }
}

// Rasterize the horizontal caps of each landmark once. Steps, paving and
// terraces then follow the actual model, even in rotated or scaled plazas.
function landmarkSurface(site: Site, geometry: THREE.BufferGeometry) {
  const width = Math.ceil(site.footprint[0] / site.scale)
  const depth = Math.ceil(site.footprint[1] / site.scale)
  const heights = new Uint8Array(width * depth)
  const pos = geometry.getAttribute('position')
  for (let i = 0; i < pos.count; i += 3) {
    const y = pos.getY(i)
    if (site.id === 'parque93' && y > 0.55) continue
    if (y <= 0 || y !== pos.getY(i + 1) || y !== pos.getY(i + 2)) continue
    const ax = pos.getX(i) + width / 2,
      az = pos.getZ(i) + depth / 2
    const bx = pos.getX(i + 1) + width / 2,
      bz = pos.getZ(i + 1) + depth / 2
    const cx = pos.getX(i + 2) + width / 2,
      cz = pos.getZ(i + 2) + depth / 2
    if ((bz - az) * (cx - ax) <= (bx - ax) * (cz - az)) continue
    const xmax = Math.min(width, Math.ceil(Math.max(ax, bx, cx)))
    const zmax = Math.min(depth, Math.ceil(Math.max(az, bz, cz)))
    const xmin = Math.max(0, Math.floor(Math.min(ax, bx, cx)))
    const h = Math.min(255, Math.round(y * 10))
    for (let j = Math.max(0, Math.floor(Math.min(az, bz, cz))); j < zmax; j++) {
      for (let k = xmin; k < xmax; k++) {
        const u = k + 0.5,
          v = j + 0.5
        if (
          (u - ax) * (bz - az) < (v - az) * (bx - ax) ||
          (u - bx) * (cz - bz) < (v - bz) * (cx - bx) ||
          (u - cx) * (az - cz) < (v - cz) * (ax - cx)
        )
          continue
        heights[j * width + k] = Math.max(h, heights[j * width + k])
      }
    }
  }
  const c = Math.cos(site.rotation) / site.scale,
    s = Math.sin(site.rotation) / site.scale
  const walkable = site.id === 'monserrate' ? 62 : site.id === 'virgilio' ? 40 : 35
  function sample(x: number, z: number) {
    const dx = x - site.x,
      dz = z - site.z
    const i = Math.floor(dx * c - dz * s + width / 2)
    const j = Math.floor(dx * s + dz * c + depth / 2)
    if (i < 0 || j < 0 || i >= width || j >= depth) return 0
    const h = heights[j * width + i]
    // The lake surface lies below the path and jetty.
    if (h > walkable || (site.id === 'simon' && h === 11)) return Infinity
    return h * 0.1 * site.scale
  }
  return { sample, heights, width, depth }
}

export function createCity(
  scene: THREE.Scene,
  ground: Ground,
  buildings: ArrayBuffer,
  trees: ArrayBuffer,
  streetClearance: Clearance = () => Infinity,
  skyline?: ArrayBuffer,
  worker?: Worker,
  district?: Record<string, THREE.IUniform>,
) {
  const appearance = materials(district)
  const batches: Batch[] = []
  const obstacles = new Map<number, number>()
  function mark(x: number, z: number, y: number, r: number) {
    for (let i = Math.floor((x - r) / 24); i <= Math.floor((x + r) / 24); i++) {
      for (let j = Math.floor((z - r) / 24); j <= Math.floor((z + r) / 24); j++) {
        const key = i * 2000 + j
        obstacles.set(key, Math.max(obstacles.get(key) || 0, y))
      }
    }
  }

  const districts = skyline
    ? createDistricts(scene, ground, appearance.walls, skyline, mark, undefined, worker, streetClearance)
    : undefined
  const collisions = collisionIndex(
    buildings.byteLength / 8 + trees.byteLength / 4 + parkFootings.length,
    (id) => districts?.replaces(id) ?? false,
  )
  function addBatches(data: ArrayBuffer, isTree: boolean) {
    const groups = new Map<number, number[]>()
    const words = new Int16Array(data),
      bytes = new Uint8Array(data)
    const stride = isTree ? 2 : 4
    const tileSize = isTree ? 384 : 768
    for (let i = 0; i < words.length; i += stride) {
      const x = words[i],
        z = words[i + 1]
      const padding = isTree ? 2 : Math.min(45, Math.max(bytes[2 * i + 4], bytes[2 * i + 5]) * 0.53)
      if (
        footprints.some(
          ({ site, radius, distance }) =>
            Math.abs(site.x - x) < radius + padding &&
            Math.abs(site.z - z) < radius + padding &&
            distance(x, z) < padding,
        )
      )
        continue
      const key = isTree
        ? Math.floor(x / tileSize) * 100 + Math.floor(z / tileSize)
        : blockAt(x, z) + (bytes[i * 2 + 7] >= 5 ? 10000 : 0)
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(i)
    }
    for (const [key, entries] of groups) {
      const mesh = new THREE.InstancedMesh(
        isTree ? tree : tower,
        isTree ? appearance.foliage : appearance.walls,
        entries.length,
      )
      const range = isTree ? 1850 : key > 5000 ? 6500 : 2900
      if (isTree) mesh.layers.enable(casterLayer)
      mesh.count = 0
      for (const i of entries) {
        const ox = words[i],
          oz = words[i + 1]
        const hash = Math.abs((ox * 73856093) ^ (oz * 19349663))
        if (isTree) {
          if (streetClearance(ox, oz) < 1.25) continue
          const r = 3.2 + (hash % 49) * 0.1
          matrix
            .makeRotationY(hash % 53)
            .scale(scale.set(r, r * (1.02 + 0.017 * (hash % 17)), r))
            .setPosition(ox, ground(ox, oz), oz)
          color.set(leaves[hash % leaves.length])
          collisions.add(ox, oz, 0.08 * r, 0.08 * r, 0)
        } else {
          const lot = fitLot(
            ox,
            oz,
            bytes[i * 2 + 4],
            bytes[i * 2 + 5],
            (bytes[i * 2 + 6] * Math.PI) / 255,
            streetClearance,
          )
          if (!lot) continue
          const { x, z, w, d, angle } = lot
          // The distant substitute still needs to reach the hillside.
          const c = Math.abs(Math.cos(angle)),
            s = Math.abs(Math.sin(angle))
          const a = 0.5 * (w * c + d * s),
            b = 0.5 * (d * c + w * s)
          const { base: y, low } = foundation(ground, x - a, z - b, x + a, z + b)
          const bottom = Math.min(y - 5, low - 1)
          const floors = bytes[i * 2 + 7]
          const h = floors * (floors > 6 ? 3.6 : 3.85) + 2
          const palette = floors > 7 ? highrise : paint
          matrix
            .makeRotationY(-angle)
            .scale(scale.set(w, y + h - bottom, d))
            .setPosition(x, bottom, z)
          color.set(palette[hash % palette.length])
          collisions.add(x, z, w * 0.5, d * 0.5, angle, key)
          if (!districts && h > 17) mark(x, z, y + h + 3, Math.max(w, d) * 0.56)
        }
        mesh.setMatrixAt(mesh.count, matrix)
        mesh.setColorAt(mesh.count++, color)
      }
      if (!mesh.count) continue
      const x = (Math.floor(words[entries[0]] / tileSize) + 0.5) * tileSize
      const z = (Math.floor(words[entries[0] + 1] / tileSize) + 0.5) * tileSize
      mesh.computeBoundingSphere()
      batches.push({ key, mesh, x, z, range, tileSize, isTree })
      scene.add(mesh)
    }
  }
  addBatches(buildings, false)
  addBatches(trees, true)

  const landmarks = footprints.map(({ site, radius, distance }) => {
    const g = createLandmark(site.id)
    const mesh = g.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.Material>
    mesh.material.dispose()
    mesh.layers.enable(casterLayer)
    const { sample, heights, width, depth } = landmarkSurface(site, mesh.geometry)
    if (site.id === 'parque93') {
      fitPark(site, mesh.geometry, g.userData.sprays, ground)
      const c = Math.cos(site.rotation),
        s = Math.sin(site.rotation)
      for (const [u, v, w, d] of parkFootings)
        collisions.add(site.x + c * u + s * v, site.z - s * u + c * v, w, d, -site.rotation)
    }
    const church = ['usaquen', 'monserrate', 'guadalupe', 'bolivar', 'lourdes', 'templo'].includes(site.id)
    mesh.material = appearance.landmark(
      heights,
      width,
      depth,
      church,
      site.id === 'colpatria',
      site.id === 'parque93' || site.id === 'usaquen',
    )
    const crown = g.userData.sprays ? parkLeaves(g.userData.sprays) : undefined
    if (crown) {
      g.add(crown.model)
      delete g.userData.sprays
    }
    const y = ground(site.x, site.z)
    g.position.set(site.x, y, site.z)
    g.rotation.y = site.rotation
    g.scale.setScalar(site.scale)
    scene.add(g)
    // The leaf cutouts extend above the solid branches. Include their
    // actual upper bound, already adjusted for the slope, in flight assist.
    if (site.id === 'parque93') crown?.model.geometry.computeBoundingBox()
    const crownTop = y + (crown?.model.geometry.boundingBox?.max.y ?? 0) * site.scale
    for (let dx = -Math.ceil(radius / 24); dx <= Math.ceil(radius / 24); dx++)
      for (let dz = -Math.ceil(radius / 24); dz <= Math.ceil(radius / 24); dz++) {
        const x = site.x + dx * 24,
          z = site.z + dz * 24
        if (distance(x, z) <= 18) {
          const base = site.id === 'parque93' ? ground(x, z) : y
          mark(x, z, Math.max(crownTop, base + site.height * site.scale), 0)
        }
      }
    return { site, radius, sample, crown }
  })
  function landmarkAt(x: number, z: number, padding = 0) {
    return landmarks.find(
      ({ site, radius }) =>
        Math.abs(site.x - x) < radius + padding && Math.abs(site.z - z) < radius + padding,
    )
  }
  return {
    get revision() {
      return districts?.revision ?? 0
    },
    obstacle: (x: number, z: number) => obstacles.get(Math.floor(x / 24) * 2000 + Math.floor(z / 24)) || 0,
    surface(x: number, z: number) {
      const h = landmarkAt(x, z)?.sample(x, z) ?? 0
      return ground(x, z) + (Number.isFinite(h) ? h : 0)
    },
    blocked(x: number, z: number, radius = 0.3) {
      if (collisions.blocked(x, z, radius) || districts?.blocked(x, z, radius)) return true
      const site = landmarkAt(x, z, radius)
      if (!site) return false
      return (
        site.sample(x, z) === Infinity ||
        site.sample(x - radius, z) === Infinity ||
        site.sample(x + radius, z) === Infinity ||
        site.sample(x, z - radius) === Infinity ||
        site.sample(x, z + radius) === Infinity
      )
    },
    update(x: number, z: number, lighting?: CityLight, streetLevel = false) {
      districts?.update(x, z, streetLevel)
      if (lighting) {
        appearance.update(lighting)
        for (const landmark of landmarks) landmark.crown?.update(lighting)
      }
      for (const batch of batches) {
        const dx = Math.abs(x - batch.x),
          dz = Math.abs(z - batch.z)
        const mesh = batch.mesh
        mesh.visible =
          dx * dx + dz * dz < batch.range ** 2 && (batch.isTree || !districts?.replaces(batch.key))
        if (!mesh.visible) continue
        const nearby = Math.max(dx, dz) - batch.tileSize * 0.5
        mesh.geometry = batch.isTree
          ? streetLevel && nearby < 120
            ? nearbyTree
            : tree
          : nearby < 460
            ? nearbyTower
            : tower
      }
    },
  }
}
