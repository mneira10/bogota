import { restaurants, type Panel } from './calle93a.ts'
import type { Ground } from './geography.ts'

// Parcel offsets are from the same UAECD tile as lotUse.json. Only dress
// the long, park-facing edge, never the whole parcel or a shared wall.
// The association's directory and street photographs guide the frontage
// designs. Individual signs and shop boundaries are approximate.
export const parkSigns = [
  'P O R T O B E L O',
  'S A L V I O',
  'PESQUERA JARAMILLO',
  'Juan Valdez',
  'STARBUCKS COFFEE',
  'CREPES & WAFFLES',
  'LEÑOS & CARBÓN',
]
const fronts: Record<number, [number, number, number]> = {
  // style, edge length in metres, approximate direction of the outward normal
  1708: [1, 16.1, 1],
  673: [2, 41.6, -1],
  6196: [7, 18.1, -1],
  1768: [4, 31.3, 2],
  2087: [5, 20.1, -2],
  454: [6, 18.1, 1],
  6637: [3, 17.9, -1],
}
export function parkFront(id: number | undefined, start: number, dx: number, dz: number) {
  if (id !== 693 || !fronts[start]) return 0
  const [style, width, side] = fronts[start]
  const normal = Math.abs(side) === 1 ? -dx : -dz
  return normal * side > 0 && Math.abs(Math.hypot(dx, dz) - width) < 0.45 ? style : 0
}

type Box = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  yaw: number,
  color: number,
  roll?: number,
) => void

// Build into the block's existing instanced trim, sharing its culling,
// streaming lifetime and shadow pass.
export function parkTrim(
  box: Box,
  ground: Ground,
  style: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  base: number,
  top: number,
  panel: (name: Panel, ax: number, az: number, bx: number, bz: number, bottom: number, top: number) => void,
) {
  const length = Math.hypot(bx - ax, bz - az)
  const dx = (bx - ax) / length,
    dz = (bz - az) / length
  const yaw = -Math.atan2(dz, dx)
  const iron = 0x293338,
    cream = 0xe5ded0,
    bronze = 0x8a5940
  const part = (
    u: number,
    h: number,
    out: number,
    w: number,
    high: number,
    depth: number,
    color: number,
    roll = 0,
  ) => {
    const x = ax + dx * (length * 0.5 + u) + dz * out,
      z = az + dz * (length * 0.5 + u) - dx * out
    box(x, base + h, z, w, high, depth, yaw, color, roll)
  }
  // The streets slope across a level shopfront. Seat the plinth, planters
  // and canopy supports at the ground directly beneath each one.
  const foot = (u: number, out: number) =>
    ground(ax + dx * (length * 0.5 + u) + dz * out, az + dz * (length * 0.5 + u) - dx * out) - base
  const restaurant = style === 3 || style === 7
  const bays = Math.max(1, Math.floor(length / 7.5))
  for (let b = 0; b < bays; b++) {
    const width = length / bays,
      u = (b + 0.5) * width - length * 0.5
    const rise = Math.max(0, -foot(u, 0.35))
    const steps = Math.ceil(rise / 0.16)
    for (let i = 0; i < steps; i++) {
      const step = ((steps - i) * rise) / steps
      part(u, step * 0.5 - rise - 0.1, 0.18 + i * 0.3, width - 0.04, step + 0.21, 0.32, 0x968778)
    }
    if (restaurant) continue
    for (const side of [-1, 1]) {
      part(u + side * width * 0.44, 1.41, 0.04, 0.066, 2.81, 0.12, iron)
      part(u + side * width * 0.24, 1.41, 0.04, 0.039, 2.81, 0.1, iron)
    }
    part(u, 2.14, 0.04, width * 0.88, 0.062, 0.1, iron)
  }
  if (restaurant) {
    const mx = (ax + bx) * 0.5,
      mz = (az + bz) * 0.5
    restaurants(
      style === 3,
      length,
      top - base,
      part,
      (name, u, y, out, w, h) => {
        const x = mx + dx * u + dz * out,
          z = mz + dz * u - dx * out
        panel(
          name,
          x - (dx * w) / 2,
          z - (dz * w) / 2,
          x + (dx * w) / 2,
          z + (dz * w) / 2,
          base + y - h / 2,
          base + y + h / 2,
        )
      },
      (out, y, w, run, rise, t, color, u = 0) => {
        const d = out + run / 2
        box(
          mx + dx * u + dz * d,
          base + y + rise / 2,
          mz + dz * u - dx * d,
          Math.hypot(run, rise) + 0.016,
          t,
          w,
          yaw + Math.PI / 2,
          color,
          Math.atan2(rise, run),
        )
      },
    )
    const reach = style === 3 ? 2.42 : 2.13
    for (const u of [-length / 2 + 0.16, 0, length / 2 - 0.16]) {
      const low = foot(u, reach)
      const lintel = style === 3 ? 3.31 : 3.71
      part(u, (lintel + low) / 2, reach, 0.11, lintel - low, 0.11, iron)
      if (style === 3 && u !== 0) continue
      part(u, low + 0.32, reach, 1.62, 0.68, 0.65, 0x433a34)
      part(u, low + 0.62, reach, 1.69, 0.1, 0.71, 0x674c40)
      for (let i = -2; i <= 2; i++) {
        const x = u + i * 0.315
        for (let j = -2; j <= 2; j++) {
          const a = j * 0.41,
            h = 0.49 + 0.15 * Math.sin(i * 3.4 + j * 1.4 + u)
          part(
            x - (Math.sin(a) * h) / 2,
            low + 0.64 + (Math.cos(a) * h) / 2,
            reach + 0.14 * Math.cos(i + j),
            0.102,
            h,
            0.18,
            [0x3c5e28, 0x546731, 0x749145, 0x375227, 0x456335][j + 2],
            a,
          )
        }
      }
    }
    return
  }
  if (style === 1) {
    // Portobelo's recessed entrance, silver piers and curved glass lantern.
    for (const k of [-1, 1]) {
      part(k * 5.85, 6.1, -0.4, 4.3, 12.24, 1.08, 0xc5c7c4)
      part(k * 3.56, 6.1, 0.16, 0.64, 12.5, 0.72, cream)
      part(k * 5.86, 1.4, 0.28, 3.65, 2.85, 0.13, 0x32444b)
      part(k * 5.85, 3, 0.59, 4.3, 0.18, 1.25, 0x807969)
    }
    for (let i = -6; i <= 6; i++) {
      const a = i * 0.13,
        r = 4.3,
        u = Math.sin(a) * r,
        out = Math.cos(a) * r - 2.86
      const px = (ax + bx) * 0.5 + dx * u + dz * out,
        pz = (az + bz) * 0.5 + dz * u - dx * out
      box(px, base + 8, pz, 0.57, 7.95, 0.13, yaw - a, 0x345464)
      box(px, base + 8, pz, 0.044, 7.98, 0.24, yaw - a, 0x9caeb3)
      for (let j = 0; j < 9; j++) box(px, base + 4.1 + j * 0.98, pz, 0.594, 0.067, 0.28, yaw - a, 0xb9c1bc)
    }
    return
  }
  const cafe = style === 4 || style === 5 || style === 6
  const canopy = style === 4 ? 0xad9a83 : style === 6 ? 0x405342 : iron
  const count = Math.max(2, Math.floor(length / 5.6)),
    span = length / count
  const reach = style === 2 ? 2.8 : 1.82
  for (let i = 0; i < count; i++) {
    const d = reach * 0.5,
      u = (i + 0.5) * span - length / 2
    box(
      ax + dx * (length * 0.5 + u) + dz * d,
      base + 2.51,
      az + dz * (length * 0.5 + u) - dx * d,
      reach + 0.01,
      0.077,
      span - 0.04,
      yaw + Math.PI / 2,
      canopy,
      0.075,
    )
    part(u, 2.42, reach, span - 0.03, 0.17, 0.08, canopy)
    part(u, 2.39, reach * 0.45, span * 0.79, 0.036, 0.048, 0xffdf9e)
  }
  for (let i = 0; i <= count; i++) {
    const u = (i / count - 0.5) * (length - 0.19)
    const low = foot(u, reach - 0.04)
    part(u, 0.77, 0.14, 0.15, 3.86, 0.32, iron)
    part(u, 2.43, reach / 2, 0.069, 0.093, reach, iron)
    if (i % 2 === 0 || i === count) part(u, (2.4 + low) * 0.5, reach - 0.04, 0.082, 2.52 - low, 0.082, iron)
    if (cafe) {
      part(u, low + 0.27, reach - 0.11, 1.01, 0.64, 0.61, style === 5 ? cream : bronze)
      for (let b = -1; b <= 1; b++)
        part(u + 0.27 * b, low + 0.75, reach - 0.11, 0.34, 0.61 - 0.11 * Math.abs(b), 0.53, 0x445a2d)
    }
  }
  if (style === 2) {
    for (let j = 0; j < Math.floor(length / 0.26); j++) {
      const u = j * 0.26 - length * 0.5
      if (Math.abs(u) > 5.15) part(u, 3.27, 0.24, 0.115, 1.44, 0.38, bronze)
    }
    part(0, 4, 0.32, length, 0.23, 0.76, iron)
  }
  if (cafe) {
    for (let level = 1; level < Math.round((top - base) / 3.3); level++) {
      const y = (level * (top - base)) / Math.round((top - base) / 3.3)
      part(0, y, 0.28, length, 0.18, 0.69, 0xb59779)
      part(0, y + 0.75, 0.57, length, 0.055, 0.07, iron)
      for (let j = 0; j < length; j += 1.1) part(j - length / 2, y + 0.41, 0.57, 0.04, 0.7, 0.04, iron)
    }
  }
}

export function salvio(box: Box, ax: number, az: number, bx: number, bz: number, base: number, top: number) {
  const length = Math.hypot(bx - ax, bz - az),
    dx = (bx - ax) / length,
    dz = (bz - az) / length
  const yaw = -Math.atan2(dz, dx)
  for (let level = 2; level <= 11; level++) {
    const y = base + ((top - base) * level) / 11
    const start = level % 3 === 0 ? 2 : 0,
      end = level % 4 === 0 ? length - 3 : length
    const u = (start + end) * 0.5
    const part = (out: number, dy: number, w: number, h: number, d: number, color: number) =>
      box(ax + dx * u + dz * out, y + dy, az + dz * u - dx * out, w, h, d, yaw, color)
    part(0.79, 0, end - start, 0.18, 1.72, 0x634438)
    part(1.52, 0.45, end - start, 0.88, 0.055, 0x35434a)
    part(1.54, 0.95, end - start, 0.05, 0.086, 0x1f2a30)
    for (let j = start; j < end; j += 0.38) {
      if (level % 2 === 0 && j > length * 0.55) break
      box(ax + dx * j + dz * 1.62, y + 0.5, az + dz * j - dx * 1.62, 0.094, 1.08, 0.127, yaw, 0x86583e)
    }
    if (level % 3 === 0) part(1.18, 1, end - start - 0.7, 0.42, 0.6, 0x445835)
  }
}

// The skylight spans the courtyard void in the cadastral model.
export function portobeloRoof(box: Box, top: number) {
  const x = 5772.8,
    z = -5233.6
  for (let i = 0; i < 40; i++) {
    const a = (i * Math.PI) / 20,
      c = Math.cos(a),
      s = Math.sin(a)
    const ring = (r: number, h: number, w: number, d: number, t: number, color: number) =>
      box(x + r * c, top + h, z + r * s, w, t, d, -a, color)
    ring(8.14, 0.32, 1.52, 1.36, 0.73, 0xddd9cb)
    for (let j = 0; j < 5; j++) {
      const r = (j + 0.5) * 1.49,
        y = 2.42 - r * r * 0.032
      ring(r, y, 1.55, r * 0.166 + 0.1, 0.57, 0x466070)
      ring(r, y + 0.32, 1.56, 0.085, 0.12, 0xd1d7ce)
      ring(r + 0.7, y + 0.32, 0.086, r * 0.167 + 0.2, 0.12, 0xd1d7ce)
    }
  }
  box(x, top + 2.74, z, 1.12, 0.28, 1.12, -0.49, 0xa4aea7)
}
