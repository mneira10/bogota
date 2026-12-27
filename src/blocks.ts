import * as THREE from 'three'
import type { Ground } from './geography.ts'

// One skyline file covers the whole map. Nine adjacent low-rise tiles travel
// together, keeping the first download small even in a dense neighbourhood.
export const tileSize = 768
const key = (i: number, j: number) => i * 100 + j
export const blockAt = (x: number, z: number) => key(Math.floor(x / tileSize), Math.floor(z / tileSize))
export function readTiles(buffer: ArrayBuffer) {
  const header = new DataView(buffer)
  const result = new Map<number, Int16Array>()
  for (let offset = 0; offset < buffer.byteLength;) {
    const i = header.getInt16(offset, true),
      j = header.getInt16(offset + 2, true)
    const length = header.getUint32(offset + 4, true)
    offset += 8
    result.set(key(i, j), new Int16Array(buffer, offset, length / 2))
    offset += length
  }
  return result
}

// A record holds the floor count, a parcel colour seed, then an exterior
// and any holes. All coordinates are signed half-metres in the game grid.
function visit(
  data: Int16Array,
  emit: (start: number, end: number, x0: number, z0: number, x1: number, z1: number) => void,
) {
  let index = 0
  while (index < data.length) {
    const start = index++
    let x0 = Infinity,
      z0 = Infinity,
      x1 = -Infinity,
      z1 = -Infinity,
      more
    do {
      more = data[index++]
      const end = index + 2 * (more & 32767)
      while (index < end) {
        const x = data[index++] * 0.5,
          z = data[index++] * 0.5
        x0 = Math.min(x0, x)
        z0 = Math.min(z0, z)
        x1 = Math.max(x1, x)
        z1 = Math.max(z1, z)
      }
    } while (more < 0)
    emit(start, index, x0, z0, x1, z1)
  }
}

function storeys(levels: number) {
  return levels * (levels >= 12 ? 3.38 : 3.12) + 0.9
}

// Use the actual contour for both the pedestrian and the taxi, including
// courtyards. Skip every edge outside the query's small bounding circle.
function intersects(data: Int16Array, start: number, end: number, x: number, z: number, r: number) {
  let inside = false
  let k = start + 1
  while (k < end) {
    const length = (data[k++] & 32767) * 2
    const stop = k + length
    let ax = data[stop - 2] * 0.5 - x,
      az = data[stop - 1] * 0.5 - z
    while (k < stop) {
      const bx = data[k++] * 0.5 - x,
        bz = data[k++] * 0.5 - z
      const dx = bx - ax,
        dz = bz - az
      if (az > 0 !== bz > 0 && ax - (az * dx) / dz > 0) inside = !inside
      const t = Math.min(1, Math.max(0, -(ax * dx + az * dz) / (dx * dx + dz * dz || 1)))
      if ((ax + dx * t) ** 2 + (az + dz * t) ** 2 <= r * r) return true
      ax = bx
      az = bz
    }
  }
  return inside
}

const brick = [0xb45d3f, 0xc57454, 0xc9846d, 0xd28c6a, 0xa4533a, 0xe3bd9a, 0xc06245, 0xe5ded0, 0xc8ad94]
const glass = [0x86a0ac, 0xaebcc1, 0xcbd5d0, 0x90abb3, 0xdfdfd5, 0x537888]

// Only close tiles need actual depth at the edge of each floor. Reuse the
// same cube for projecting balconies, roof copings and lift enclosures.
const unit = new THREE.BoxGeometry()
const trimMaterial = new THREE.MeshLambertMaterial()
function detailing() {
  const matrices: number[] = [],
    colors: number[] = []
  const transform = new THREE.Matrix4(),
    scale = new THREE.Vector3(),
    tint = new THREE.Color()
  function box(x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, color: number) {
    transform
      .makeRotationY(yaw)
      .scale(scale.set(w, h, d))
      .setPosition(x, y, z)
    transform.toArray(matrices, matrices.length)
    tint.setHex(color).toArray(colors, colors.length)
  }
  function add(
    data: Int16Array,
    start: number,
    end: number,
    ring: THREE.Vector2[],
    seed: number,
    floors: number,
    y: number,
    top: number,
  ) {
    let a = ring[ring.length - 1],
      edge = 0
    let left = a,
      right = a
    for (const b of ring) {
      const span = a.distanceTo(b)
      if (span > edge) {
        edge = span
        left = a
        right = b
      }
      if (floors >= 5 && span > 2.5) {
        box(
          (a.x + b.x) * 0.5,
          top + 0.15,
          (a.y + b.y) * 0.5,
          span + 0.1,
          0.36,
          0.27,
          -Math.atan2(b.y - a.y, b.x - a.x),
          seed > 0.45 ? 0xb3aca2 : 0x9b5c45,
        )
      }
      a = b
    }
    if (edge < 7) return
    const dx = (right.x - left.x) / edge,
      dz = (right.y - left.y) / edge
    const yaw = -Math.atan2(dz, dx)
    const x = (left.x + right.x) * 0.5,
      z = (left.y + right.y) * 0.5
    function part(
      offset: number,
      out: number,
      level: number,
      width: number,
      h: number,
      d: number,
      color: number,
    ) {
      box(x + dx * offset + dz * out, level, z + dz * offset - dx * out, width, h, d, yaw, color)
    }
    if (floors >= 5 && floors < 17 && seed < 0.57) {
      const width = Math.min(edge * 0.41, 5.8)
      const shift = (seed - 0.29) * edge * 0.54
      for (let i = 1; i < floors; i++) {
        const h = y + ((top - y) * i) / floors
        part(shift, 0.43, h, width, 0.19, 1.06, 0xcebcaa)
        part(shift, 0.9, h + 0.46, width, 0.77, 0.095, 0x485760)
        part(shift, 0.91, h + 0.92, width, 0.1, 0.14, 0xe0d6c5)
        for (const side of [-1, 1])
          part(shift + side * (width * 0.5 - 0.06), 0.45, h + 0.45, 0.12, 0.86, 0.93, 0x886151)
      }
    }
    if (floors < 3 || seed < 0.2) return
    // Keep rooftop equipment away from narrow wings and courtyard openings.
    for (const u of [-2.1, 0, 2.1])
      for (const v of [1, 4]) {
        if (!intersects(data, start, end, x + dx * u - dz * v, z + dz * u + dx * v, 0)) return
      }
    const h = floors > 5 ? 2.25 : 1.45
    part(0, -2.5, top + h * 0.5, 4.1, h, 2.9, 0x938779)
    part(0, -2.5, top + h, 4.38, 0.17, 3.15, 0xd7cfc1)
    part(0.6, -2.6, top + h + 0.23, 1.87, 0.32, 1.24, 0x52595c)
  }
  return { add, matrices, colors }
}

// Bake indexed wall strips and triangulate the roofs once per active tile.
// A single draw call can cover thousands of different footprints.
export function bakeBlock(data: Int16Array, ground: Ground) {
  const vertices: number[] = [],
    normals: number[] = [],
    uv: number[] = [],
    paint: number[] = [],
    slabs: number[] = [],
    indices: number[] = []
  const bounds: number[] = []
  const trim = detailing()
  const tint = new THREE.Color()
  let seed = 0,
    height = 0
  function vertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
    w: number,
    kind: number,
  ) {
    vertices.push(x, y, z)
    normals.push(nx, ny, nz)
    uv.push(u, v)
    paint.push(tint.r * 255, tint.g * 255, tint.b * 255)
    slabs.push(w, height, seed, kind)
  }
  function wall(ax: number, az: number, bx: number, bz: number, bottom: number, top: number, kind = 0) {
    const w = Math.hypot(bx - ax, bz - az)
    const nx = (bz - az) / w,
      nz = (ax - bx) / w
    const i = vertices.length / 3
    vertex(ax, bottom, az, nx, 0, nz, 0, 0, w, kind)
    vertex(ax, top, az, nx, 0, nz, 0, 1, w, kind)
    vertex(bx, bottom, bz, nx, 0, nz, 1, 0, w, kind)
    vertex(bx, top, bz, nx, 0, nz, 1, 1, w, kind)
    indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  }
  visit(data, (start, end, x0, z0, x1, z1) => {
    const floors = data[start] & 255
    seed = (data[start] >>> 8) / 256
    const palette = floors > 10 && seed > 0.36 ? glass : brick
    tint.setHex(palette[Math.floor(seed * 173) % palette.length])
    const x = (x0 + x1) / 2,
      z = (z0 + z1) / 2
    const y = ground(x, z),
      top = y + storeys(floors)
    height = floors * 3.65 + 5
    bounds.push(x0, z0, x1, z1, start, end)
    const rings: THREE.Vector2[][] = []
    let k = start + 1
    const roof = vertices.length / 3
    while (k < end) {
      const count = data[k++] & 32767
      const ring = []
      for (let j = 0; j < count; j++) {
        const px = data[k++] * 0.5,
          pz = data[k++] * 0.5
        ring.push(new THREE.Vector2(px, pz))
        vertex(px, top, pz, 0, 1, 0, px, pz, 0, -1)
      }
      rings.push(ring)
    }
    if (rings.length === 1 && rings[0].length === 4 && isConvex(rings[0])) {
      indices.push(roof, roof + 2, roof + 1, roof, roof + 3, roof + 2)
    } else {
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1)))
        indices.push(roof + a, roof + c, roof + b)
    }
    trim.add(data, start, end, rings[0], seed, floors, y, top)
    for (const ring of rings) {
      let a = ring[ring.length - 1]
      for (const b of ring) {
        wall(a.x, a.y, b.x, b.y, y - 5, top)
        a = b
      }
    }
  })
  return {
    vertices: new Float32Array(vertices),
    normals: new Float32Array(normals),
    uv: new Float32Array(uv),
    paint: new Uint8Array(paint),
    slabs: new Float32Array(slabs),
    indices: vertices.length / 3 >= 65535 ? new Uint32Array(indices) : new Uint16Array(indices),
    extents: new Float32Array(bounds),
    matrices: new Float32Array(trim.matrices),
    colors: new Float32Array(trim.colors),
  }
}
type Baked = ReturnType<typeof bakeBlock>
export function buildBlock(data: Int16Array, baked: Baked) {
  const { vertices, normals, uv, paint, slabs, indices, extents, matrices, colors } = baked
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geometry.setAttribute('paint', new THREE.BufferAttribute(paint, 3, true))
  geometry.setAttribute('slab', new THREE.BufferAttribute(slabs, 4))
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  geometry.computeBoundingSphere()
  let trim: THREE.InstancedMesh | undefined
  if (matrices.length) {
    trim = new THREE.InstancedMesh(unit, trimMaterial, matrices.length / 16)
    trim.instanceMatrix.array.set(matrices)
    trim.instanceColor = new THREE.InstancedBufferAttribute(colors, 3)
  }
  const cells = new Map<number, number[]>()
  for (let k = 0; k < extents.length; k += 6) {
    for (let i = Math.floor(extents[k] / 64); i <= Math.floor(extents[k + 2] / 64); i++)
      for (let j = Math.floor(extents[k + 1] / 64); j <= Math.floor(extents[k + 3] / 64); j++) {
        const key = i * 1024 + j
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key)!.push(k)
      }
  }
  function blocked(x: number, z: number, r: number) {
    for (let a = Math.floor((x - r) / 64); a <= Math.floor((x + r) / 64); a++)
      for (let b = Math.floor((z - r) / 64); b <= Math.floor((z + r) / 64); b++) {
        const list = cells.get(a * 1024 + b)
        if (!list) continue
        for (const i of list) {
          if (
            extents[i] > x + r ||
            extents[i + 1] > z + r ||
            extents[i + 2] < x - r ||
            extents[i + 3] < z - r
          )
            continue
          if (intersects(data, extents[i + 4], extents[i + 5], x, z, r)) return true
        }
      }
    return false
  }
  return { geometry, blocked, trim }
}

function isConvex(ring: THREE.Vector2[]) {
  for (let i = 0; i < 4; i++) {
    const a = ring[i],
      b = ring[(i + 1) % 4],
      c = ring[(i + 2) % 4]
    if ((b.x - a.x) * (c.y - b.y) < (b.y - a.y) * (c.x - b.x)) return false
  }
  return true
}

export async function loadBlocks(i: number, j: number) {
  const response = await fetch('/world/blocks/' + i + '_' + j + '.bin')
  if (!response.ok || !response.body) throw Error('Neighbourhood unavailable')
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  return readTiles(await new Response(stream).arrayBuffer())
}

type Block = ReturnType<typeof buildBlock> & { mesh: THREE.Mesh }
export function createDistricts(
  scene: THREE.Scene,
  ground: Ground,
  walls: THREE.Material,
  skyline: ArrayBuffer,
  mark: (x: number, z: number, y: number, r: number) => void,
  load = loadBlocks,
  worker?: Worker,
) {
  const towers = readTiles(skyline)
  const districts = new Map<number, Map<number, Int16Array>>()
  const pending = new Set<number>()
  const active = new Map<number, Block>()
  const failed = new Map<number, number>()
  const baking = new Set<number>()
  const ready = new Map<number, Baked>()
  if (worker) {
    worker.onmessage = ({ data }: { data: { id: number; baked: Baked } }) => {
      baking.delete(data.id)
      ready.set(data.id, data.baked)
      dirty = true
    }
    worker.onerror = () => {
      worker?.terminate()
      worker = undefined
      baking.clear()
      dirty = true
    }
  }
  let lastX = Infinity,
    lastZ = Infinity,
    dirty = true

  // The flight controller must know about towers before their mesh is in
  // view, even with a slow network or after a long-distance map jump.
  for (const data of towers.values())
    visit(data, (start, _end, x0, z0, x1, z1) => {
      const x = (x0 + x1) * 0.5,
        z = (z0 + z1) * 0.5
      if ((data[start] & 255) < 6) return
      const h = ground(x, z) + storeys(data[start] & 255) + 3
      for (let i = Math.floor(x0 / 24); i <= Math.floor(x1 / 24); i++)
        for (let j = Math.floor(z0 / 24); j <= Math.floor(z1 / 24); j++) mark(i * 24 + 12, j * 24 + 12, h, 0)
    })
  function request(i: number, j: number) {
    const id = key(i, j)
    if (pending.has(id) || (failed.get(id) ?? 0) > performance.now()) return
    pending.add(id)
    load(i, j)
      .then((data) => {
        districts.set(id, data)
        dirty = true
      })
      .catch(() => {
        // Keep the coarse, always-available block if this optional tile fails.
        failed.set(id, performance.now() + 30000)
      })
      .finally(() => pending.delete(id))
  }
  function update(x: number, z: number) {
    if (!dirty && Math.hypot(x - lastX, z - lastZ) < 85) return
    lastX = x
    lastZ = z
    dirty = false
    const used = new Set<number>(),
      groups = new Set<number>(),
      close = new Set<number>()
    const jobs: { id: number; dist: number; data: Int16Array }[] = []
    for (let i = Math.floor(x / tileSize) - 4; i <= Math.floor(x / tileSize) + 4; i++)
      for (let j = Math.floor(z / tileSize) - 4; j <= Math.floor(z / tileSize) + 4; j++) {
        const id = key(i, j),
          high = towers.get(id)
        if (!high) continue
        const dist = Math.hypot(x - (i + 0.5) * tileSize, z - (j + 0.5) * tileSize)
        if (dist < 930) {
          close.add(id + 10000)
          close.add(id)
        }
        if (dist < 2350 && high.length) {
          used.add(id + 10000)
          if (!active.has(id + 10000)) jobs.push({ id: id + 10000, dist, data: high })
        }
        if (dist > 1120) continue
        const a = Math.floor(i / 3),
          b = Math.floor(j / 3),
          group = key(a, b)
        groups.add(group)
        const local = districts.get(group)?.get(id)
        if (!local) {
          request(a, b)
          continue
        }
        used.add(id)
        if (!active.has(id)) jobs.push({ id, dist, data: local })
      }
    for (const [id, block] of active)
      if (!used.has(id)) {
        scene.remove(block.mesh)
        block.geometry.dispose()
        block.trim?.dispose()
        active.delete(id)
      }
    for (const group of districts.keys()) if (!groups.has(group)) districts.delete(group)
    // Keep at most three jobs in flight so a map jump can reprioritise
    // immediately. Discard any late result for an out-of-range tile.
    for (const id of ready.keys()) if (!used.has(id)) ready.delete(id)
    jobs.sort((a, b) => a.dist - b.dist)
    if (worker)
      for (const job of jobs) {
        if (baking.size >= 3) break
        if (ready.has(job.id) || baking.has(job.id)) continue
        baking.add(job.id)
        const data = job.data.slice()
        worker.postMessage({ id: job.id, data }, [data.buffer])
      }
    // Upload at most one new mesh per frame.
    const next = worker ? jobs.find((job) => ready.has(job.id)) : jobs[0]
    if (next) {
      const block = buildBlock(next.data, ready.get(next.id) ?? bakeBlock(next.data, ground))
      ready.delete(next.id)
      const mesh = new THREE.Mesh(block.geometry, walls)
      if (block.trim) mesh.add(block.trim)
      active.set(next.id, { ...block, mesh })
      scene.add(mesh)
      dirty = jobs.length > 1
    }
    for (const [id, block] of active) if (block.trim) block.trim.visible = close.has(id)
  }
  function blocked(x: number, z: number, r: number) {
    for (const block of active.values()) if (block.blocked(x, z, r)) return true
    return false
  }
  return { update, blocked, replaces: (id: number) => active.has(id) }
}
