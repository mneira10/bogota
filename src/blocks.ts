import { panels, type Panel } from './calle93a.ts'
import { parkFront, parkTrim, portobeloRoof, salvio } from './parkFacades.ts'
import lotUse from './lotUse.json' with { type: 'json' }
import { casterLayer } from './shadows.ts'
import * as THREE from 'three'
import { foundation, type Ground } from './geography.ts'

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

function parcelSeed(header: number) {
  // Reading the packed header through Int16Array sign-extends its high byte.
  return ((header >> 8) & 255) / 256
}

export function storeys(levels: number) {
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
const stucco = [0xebe2cc, 0xe4c788, 0xf1e9df, 0xdca871, 0xc2cfc0, 0xe7d9bf, 0xd48462, 0xf1ead9]
// Index the municipal use table by the packed tile and offset. Edge codes
// are ordered last-to-first, first-to-second, etc., as in the outer ring.
type LotUse = [main: number, groundFloor: number, edges: string]
const parcels = lotUse as unknown as Record<number, Record<number, LotUse>>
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
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw: number,
    color: number,
    roll = 0,
  ) {
    transform.makeRotationY(yaw)
    if (roll) transform.multiply(new THREE.Matrix4().makeRotationZ(roll))
    transform.scale(scale.set(w, h, d)).setPosition(x, y, z)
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
    lot?: LotUse,
  ) {
    let a = ring[ring.length - 1],
      edge = 0
    let left = a,
      right = a
    for (let i = 0; i < ring.length; i++) {
      const b = ring[i]
      const span = a.distanceTo(b)
      if (span > edge && (!lot || lot[2][i] === '1')) {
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
    if (floors >= 5 && floors < 17 && (lot ? lot[0] === 3 || lot[0] === 7 : seed < 0.57)) {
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
  return { add, box, matrices, colors }
}

// Bake indexed wall strips and triangulate the roofs once per active tile.
// A single draw call can cover thousands of different footprints.
export function bakeBlock(
  data: Int16Array,
  ground: Ground,
  id?: number,
  include?: (data: Int16Array, start: number, end: number) => boolean,
) {
  const vertices: number[] = [],
    normals: number[] = [],
    uv: number[] = [],
    paint: number[] = [],
    slabs: number[] = [],
    indices: number[] = []
  const bounds: number[] = []
  const trim = detailing()
  const district = id === undefined ? undefined : parcels[id]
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
  function wall(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    bottom: number,
    top: number,
    v: number,
    kind: number,
    panel?: Panel,
  ) {
    const w = Math.hypot(bx - ax, bz - az)
    const nx = (bz - az) / w,
      nz = (ax - bx) / w
    const i = vertices.length / 3
    // The panel is viewed from outside, so A is its right-hand edge.
    // Leave a gutter at the atlas boundaries for linear filtering.
    let u0 = 0,
      high = 1,
      low = v
    if (panel) {
      const [row, pixels] = panels[panel]
      u0 = 1 - 2 / 512
      high = 1 - (row + 2) / 2048
      low = 1 - (row + pixels - 2) / 2048
    }
    const u1 = 1 - u0
    vertex(ax, bottom, az, nx, 0, nz, u0, low, w, kind)
    vertex(ax, top, az, nx, 0, nz, u0, high, w, kind)
    vertex(bx, bottom, bz, nx, 0, nz, u1, low, w, kind)
    vertex(bx, top, bz, nx, 0, nz, u1, high, w, kind)
    indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  }
  visit(data, (start, end, x0, z0, x1, z1) => {
    if (include && !include(data, start, end)) return
    const floors = data[start] & 255
    seed = parcelSeed(data[start])
    const lot = district?.[start]
    const palette = lot
      ? lot[0] === 6
        ? glass
        : x0 > 7000 && floors < 5
          ? stucco
          : brick
      : floors > 10 && seed > 0.36
        ? glass
        : brick
    tint.setHex(palette[Math.floor(seed * 173) % palette.length])
    const { base: y, low } = foundation(ground, x0, z0, x1, z1)
    const top = y + storeys(floors),
      bottom = Math.min(y - 5, low - 1)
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
    const outline = rings[0]
    const quad = rings.length === 1 && outline.length === 4 && isConvex(outline)
    let pitched = false
    if (quad && floors <= 4 && (lot ? x0 > 7000 && seed < 0.74 : seed < 0.48)) {
      // Inset each end of the ridge so even skew lots have a watertight
      // hip roof. Keep the original four eaves on the surveyed wall edges.
      const lengths = outline.map((a, i) => a.distanceTo(outline[(i + 1) % 4]))
      const short = Math.min(...lengths),
        long = Math.max(...lengths)
      if (short > 3.2 && long < 46 && short < 19) {
        const i = lengths.indexOf(long)
        const a = outline[i],
          b = outline[(i + 1) % 4],
          c = outline[(i + 2) % 4],
          d = outline[(i + 3) % 4]
        const first = a.clone().lerp(d, 0.5),
          last = b.clone().lerp(c, 0.5)
        const rise = Math.min(2.4, short * (0.135 + seed * 0.13))
        const overhang = Math.min(0.35, (short * 0.34) / long)
        const ridge = roof + 4
        for (const t of [overhang, 1 - overhang]) {
          const p = first.clone().lerp(last, t)
          vertex(p.x, top + rise, p.y, 0, 1, 0, p.x, p.y, 0, -2)
        }
        const dx = (b.x - a.x) / long,
          dz = (b.y - a.y) / long
        for (let k = roof; k < roof + 6; k++) {
          const x = vertices[k * 3] - a.x,
            z = vertices[k * 3 + 2] - a.y
          uv[2 * k] = dx * x + dz * z
          uv[2 * k + 1] = dx * z - dz * x
          slabs[k * 4 + 3] = -2
        }
        const v = (j: number) => roof + ((j + i) % 4)
        indices.push(
          v(0),
          ridge,
          v(1),
          v(1),
          ridge,
          ridge + 1,
          v(1),
          ridge + 1,
          v(2),
          v(2),
          ridge + 1,
          v(3),
          v(3),
          ridge + 1,
          ridge,
          v(3),
          ridge,
          v(0),
        )
        pitched = true
      }
    }
    if (!pitched) {
      if (quad) {
        indices.push(roof, roof + 2, roof + 1, roof, roof + 3, roof + 2)
      } else {
        for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outline, rings.slice(1)))
          indices.push(roof + a, roof + c, roof + b)
      }
      if (id === 693 && start === 6910) portobeloRoof(trim.box, top)
      else trim.add(data, start, end, outline, seed, floors, y, top, lot)
    }
    for (const ring of rings) {
      let a = ring[ring.length - 1]
      for (let i = 0; i < ring.length; i++) {
        const b = ring[i]
        const edge = ring === outline ? lot?.[2][i] : '0'
        let kind = !lot ? 0 : edge === '2' ? 9 : lot[0] + (edge === '1' ? 10 * lot[1] : 0)
        if (edge === '1') {
          const profile = parkFront(id, start, b.x - a.x, b.y - a.y)
          if (profile) {
            kind = profile * 100 + (profile <= 2 ? 46 : 55)
            parkTrim(
              trim.box,
              ground,
              profile,
              a.x,
              a.y,
              b.x,
              b.y,
              y,
              top,
              (name, ax, az, bx, bz, bottom, top) => wall(ax, az, bx, bz, bottom, top, 0, -3, name),
            )
          }
          if (id === 10693 && start === 995 && b.x - a.x > 23) salvio(trim.box, a.x, a.y, b.x, b.y, y, top)
        }
        wall(
          a.x,
          a.y,
          b.x,
          b.y,
          bottom,
          top,
          1 - (((top - bottom) / (top - y)) * (height - 5)) / height,
          kind,
        )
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
  return { geometry, blocked, trim, data, extents }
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

type Block = ReturnType<typeof buildBlock> & { mesh: THREE.Mesh; id: number }
// Small features get real depth at walking distance. Work only on nearby
// street-facing edges, never across courtyard paths or party walls.
type Clearance = (x: number, z: number) => number
function frontages(blocks: Iterable<Block>, x: number, z: number, ground: Ground, clearance: Clearance) {
  const { box, matrices, colors } = detailing()
  plots: for (const { data, extents, id } of blocks) {
    for (let i = 0; i < extents.length; i += 6) {
      if (
        extents[i] > x + 128 ||
        extents[i + 2] < x - 128 ||
        extents[i + 1] > z + 128 ||
        extents[i + 3] < z - 128
      )
        continue
      const [x0, z0, x1, z1, start] = extents.subarray(i, i + 5)
      const lot = parcels[id]?.[start]
      const seed = parcelSeed(data[start]),
        floors = data[start] & 255
      const { base } = foundation(ground, x0, z0, x1, z1)
      const h = storeys(floors),
        level = h / floors
      const first = start + 2,
        end = first + 2 * (data[start + 1] & 32767)
      for (let j = first; j < end; j += 2) {
        const k = j + 2 === end ? first : j + 2
        if (lot && lot[2][(k - first) / 2] !== '1') continue
        const ax = data[j] * 0.5,
          az = data[j + 1] * 0.5
        const ux = data[k] * 0.5 - ax,
          uz = data[k + 1] * 0.5 - az
        const width = Math.hypot(ux, uz)
        if (width < 3.1 || parkFront(id, start, ux, uz)) continue
        const dx = ux / width,
          dz = uz / width
        const cx = ax + ux * 0.5,
          cz = az + uz * 0.5
        const gap = clearance(cx, cz)
        if (gap < 1 || (!lot && (gap > 14 || clearance(cx + dz, cz - dx) > gap - 0.46))) continue
        const yaw = -Math.atan2(dz, dx)
        const piece = (u: number, y: number, w: number, height: number, depth: number, color: number) => {
          const d = depth * 0.5 - 0.025
          box(ax + dx * u + dz * d, base + y, az + dz * u - dx * d, w, height, depth, yaw, color)
        }
        const dining = lot?.[1] === 5
        const shop = (lot ? dining || lot[1] === 4 : seed > 0.31) && width > 4.7,
          office = lot ? lot[0] === 6 : floors >= 10 && seed > 0.36
        const bays = Math.max(1, Math.floor(width / (office ? 2.65 : 3.8)))
        const span = width / bays,
          entry = width - span * 0.5
        const pale = seed < 0.5 ? 0xdbcbb5 : 0xc9c3b8
        if (shop) {
          const canvas = [0x854533, 0x2f6053, 0x34475c, 0xc5975e][Math.floor(seed * 32) % 4]
          if (dining) {
            // Sloped canvas with alternating gores, a short valance and brass trim.
            const stripes = Math.ceil((width - 0.18) / 0.38),
              band = (width - 0.18) / stripes
            for (let b = 0; b < stripes; b++) {
              const u = 0.09 + (b + 0.5) * band
              const color = b % 2 ? canvas : seed < 0.55 ? 0xf5dfb2 : 0xe0c5a2
              box(
                ax + dx * u + dz * 0.66,
                base + level * 0.74,
                az + dz * u - dx * 0.66,
                1.46,
                0.075,
                band,
                yaw + Math.PI / 2,
                color,
                0.31,
              )
              box(
                ax + dx * u + dz * 1.34,
                base + level * 0.74 - 0.31,
                az + dz * u - dx * 1.34,
                0.08,
                0.19,
                band,
                yaw + Math.PI / 2,
                color,
              )
            }
            piece(width / 2, level * 0.81, width - 0.12, 0.076, 0.25, 0xcfa86c)
          } else {
            piece(width * 0.5, level * 0.75, width - 0.17, 0.135, 1.06, canvas)
            piece(width * 0.5, level * 0.714, width - 0.18, 0.15, 1.1, canvas)
            piece(width * 0.5, level * 0.686, width - 0.16, 0.048, 1.11, pale)
          }
          const count = Math.max(1, Math.floor(width / 7.5))
          for (let b = 0; b <= count; b++)
            piece(0.13 + ((width - 0.26) * b) / count, level * 0.35, 0.22, level * 0.7, 0.21, 0x69645f)
        } else {
          piece(entry, level * 0.774, 2.42, 0.17, 1.07, pale)
          for (const side of [-1, 1]) piece(entry + side * 1.02, level * 0.38, 0.15, level * 0.75, 0.26, pale)
        }
        if (lot && !shop) {
          const iron = office ? 0x273038 : 0x453327
          piece(entry, level * 0.74, 2.2, 0.08, 1.24, iron)
          for (const sign of [-1, 1]) piece(entry + sign * 1.1, level * 0.36, 0.075, level * 0.74, 0.34, iron)
          if (!office && floors <= 4) {
            for (let b = 0; b < bays - 1; b++)
              for (let n = -3; n <= 3; n++)
                piece((b + 0.5) * span + n * span * 0.069, level * 0.51, 0.035, level * 0.56, 0.12, iron)
          }
        }
        if (office && floors > 1) {
          for (let b = 0; b <= bays; b++)
            piece(0.1 + ((width - 0.2) * b) / bays, (h + level) * 0.5, 0.13, h - level, 0.26, 0x58636c)
        } else {
          for (let f = 0; f < Math.min(floors, 10); f++) {
            const ledge = (f + 0.259 - 0.063 * seed) * level
            for (let b = 0; b < (f === 0 ? (shop ? 0 : bays - 1) : bays); b++) {
              const w = span * (0.44 + 0.25 * seed) + 0.24
              piece((b + 0.5) * span, ledge - 0.059, w, 0.124, 0.255, pale)
              if (seed < 0.28)
                piece((b + 0.5) * span, (f + 0.741 + 0.063 * seed) * level + 0.07, w, 0.14, 0.15, 0x864e38)
            }
          }
        }
        if (matrices.length > 16 * 7200) break plots
      }
    }
  }
  const mesh = new THREE.InstancedMesh(unit, trimMaterial, matrices.length / 16)
  mesh.instanceMatrix.array.set(matrices)
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(colors), 3)
  mesh.layers.enable(casterLayer)
  return mesh
}

export function createDistricts(
  scene: THREE.Scene,
  ground: Ground,
  walls: THREE.Material,
  skyline: ArrayBuffer,
  mark: (x: number, z: number, y: number, r: number) => void,
  load = loadBlocks,
  worker?: Worker,
  clearance?: Clearance,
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
  let revision = 0
  let lastX = Infinity,
    lastZ = Infinity,
    dirty = true

  // The flight controller must know about towers before their mesh is in
  // view, even with a slow network or after a long-distance map jump.
  for (const data of towers.values())
    visit(data, (start, _end, x0, z0, x1, z1) => {
      if ((data[start] & 255) < 6) return
      const h = foundation(ground, x0, z0, x1, z1).base + storeys(data[start] & 255) + 3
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
  function stream(x: number, z: number) {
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
        revision++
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
      const block = buildBlock(next.data, ready.get(next.id) ?? bakeBlock(next.data, ground, next.id))
      ready.delete(next.id)
      const mesh = new THREE.Mesh(block.geometry, walls)
      mesh.layers.enable(casterLayer)
      if (block.trim) {
        mesh.add(block.trim)
        block.trim.layers.enable(casterLayer)
      }
      if (next.dist < 760) revision++
      active.set(next.id, { ...block, mesh, id: next.id })
      scene.add(mesh)
      dirty = jobs.length > 1
    }
    // On the restaurant tile the instanced volumes support painted wall
    // panels. Keep them together until the whole low-rise tile streams out.
    for (const [id, block] of active) if (block.trim) block.trim.visible = id === 693 || close.has(id)
  }
  function blocked(x: number, z: number, r: number) {
    for (const block of active.values()) if (block.blocked(x, z, r)) return true
    return false
  }
  let features: THREE.InstancedMesh | undefined
  let frontX = Infinity,
    frontZ = Infinity
  let previous = -1
  function update(x: number, z: number, local = false) {
    stream(x, z)
    if (!clearance) return
    if (!local) {
      if (features) features.visible = false
      return
    }
    if (previous !== revision || Math.hypot(x - frontX, z - frontZ) > 30) {
      if (features) {
        scene.remove(features)
        features.dispose()
      }
      features = frontages(active.values(), x, z, ground, clearance)
      scene.add(features)
      previous = revision
      frontX = x
      frontZ = z
    }
    if (features) features.visible = true
  }
  return {
    update,
    blocked,
    get revision() {
      return revision
    },
    replaces: (id: number) => active.has(id),
  }
}
