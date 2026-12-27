import { CatmullRomCurve3, Vector3 } from 'three'
import { type Site, type Point, wall, gold, dark, red, tau, trees } from './site.ts'

const aqua = 0x42b9ce
const blue = 0x185189
const yellow = 0xffc523
const cream = 0xf4deb1
const orange = 0xff752b

// The site's box helper rotates about the centre of the box, with Y at the base.
function beam(s: Site, a: Point, b: Point, width: number, color: number) {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2]
  const yaw = Math.atan2(-z, x)
  const slope = Math.atan2(y, Math.hypot(x, z))
  s.box(
    a[0] + x / 2,
    a[1] + (y - width) / 2,
    a[2] + z / 2,
    Math.hypot(x, y, z) + width * 0.18,
    width,
    width,
    color,
    yaw,
    slope,
  )
}

function wheel(s: Site) {
  const cx = -97,
    cz = 67,
    yaw = -1.05
  const palette = [red, orange, yellow, 0x5fc660, aqua, blue, 0xc655aa]
  const point = (u: number, y: number, v: number): Point => [
    cx + Math.cos(yaw) * u + Math.sin(yaw) * v,
    y,
    cz - Math.sin(yaw) * u + Math.cos(yaw) * v,
  ]
  const rim = (angle: number, r: number, v: number) => point(Math.cos(angle) * r, 47 + Math.sin(angle) * r, v)
  s.round(cx, 0.5, cz, 38, 38, 1, cream, 24)
  for (const side of [-1, 1]) {
    for (const dir of [-1, 1]) beam(s, point(dir * 22, 1, side * 13), point(0, 47, side * 5), 3.8, wall)
    for (let i = 0; i < 24; i++) {
      const a = (tau * i) / 24,
        b = (tau * (i + 1)) / 24
      beam(s, rim(a, 39, side * 3), rim(b, 39, side * 3), 1.75, wall)
      if (side === 1) beam(s, rim(a, 34, 3), rim(b, 34, 3), 1.5, blue)
      beam(s, point(0, 47, side * 4), rim(a, 39, side * 3), 1.05, i % 2 ? wall : yellow)
      if (side === -1) {
        const [x, y, z] = rim(a, 40, 0)
        const color = palette[i % palette.length]
        s.box(x, y - 4, z, 5.6, 6, 8, color, yaw)
        s.box(x, y - 2, z, 5.8, 2, 8.2, dark, yaw)
      }
    }
  }
  beam(s, point(0, 47, -7), point(0, 47, 7), 8, red)
  s.oval(cx, 47, cz, 7.5, 7.5, 7.5, yellow)
}

function coaster(s: Site) {
  // A raised lift hill, a sweeping drop into a vertical loop and a banked return.
  const path = new CatmullRomCurve3(
    [
      [-113, 7, -45],
      [-116, 24, -103],
      [-73, 46, -114],
      [-22, 60, -113],
      [7, 44, -92],
      [35, 10, -55],
      [55, 8, -51],
      [72, 21, -50],
      [64, 44, -48],
      [42, 41, -46],
      [36, 19, -45],
      [53, 7, -41],
      [105, 15, -29],
      [125, 31, -64],
      [105, 25, -108],
      [76, 12, -111],
      [39, 22, -90],
      [11, 15, -53],
      [-21, 8, -39],
      [-77, 7, -31],
    ].map(([x, y, z]) => new Vector3(x, y, z)),
    true,
  )
  const rail = path.getSpacedPoints(106)
  for (let i = 0; i < rail.length - 1; i++) {
    const p = rail[i],
      q = rail[i + 1]
    beam(s, p.toArray(), q.toArray(), 3.6, red)
    beam(s, [p.x, p.y + 2, p.z], [q.x, q.y + 2, q.z], 1.85, orange)
    if (i % 2 === 0) {
      const lean = i % 4 === 0 ? 4 : -4
      beam(s, [p.x + lean, 0.8, p.z], p.toArray(), 1.9, blue)
      if (p.y > 25) beam(s, [p.x, 1, p.z - 10], p.toArray(), 1.8, aqua)
    }
    if (i >= 5 && i < 10) s.box(p.x, p.y + 2, p.z, 6, 4, 5, yellow)
  }
  s.box(-62, 1, -31, 58, 7, 19, cream)
  s.box(-62, 10, -31, 60, 2, 21, blue)
}

function jet(s: Site, x: number, z: number, dir: number, color: number) {
  const point = (dx: number, y: number, dz: number): Point => [x + dx * dir, y, z + dz * dir]
  s.oval(x, 5, z, 2.9, 3, 23, wall)
  s.oval(x, 5.8, z - 18 * dir, 2, 0.95, 2.6, dark)
  for (const side of [-1, 1]) {
    const a = point(0, 5, -5),
      b = point(side * 20, 6, 5),
      c = point(side * 20, 6, 8),
      d = point(0, 5, 4)
    if (side === 1) s.face(a, d, c, 0xd9e3eb, b)
    else s.face(a, b, c, 0xd9e3eb, d)
    s.oval(x + side * 8, 3, z - dir * 2, 1.7, 1.7, 3.4, color)
    s.box(x + side * 4, 6, z + 17 * dir, 10, 0.9, 3, wall, -side * 0.32)
  }
  s.box(x, 5, z + 18 * dir, 1, 8, 5, color)
  s.box(x, 10, z + 20 * dir, 1, 5, 4, color)
}

export function salitre(s: Site) {
  s.box(0, -1, 0, 320, 1.5, 300, 0x76a44c)
  s.box(0, 0.5, 9, 310, 0.35, 17, cream)
  s.box(7, 0.5, 36, 17, 0.45, 225, cream)
  s.box(69, 0.5, 68, 18, 0.43, 130, cream, -0.48)
  s.round(17, 0.7, 14, 40, 40, 0.35, cream, 24)
  wheel(s)
  coaster(s)
  jet(s, -119, 107, -1, red)
  // The drop tower, striped pavilions and entrance plaza.
  s.round(-45, 0.6, 32, 17, 17, 1.6, cream)
  s.round(-45, 2, 32, 4, 3, 69, red, 8)
  for (let y = 10; y <= 70; y += 12) s.round(-45, y, 32, 4.2, 4.2, 4, wall, 8)
  s.round(-45, 49, 32, 10, 10, 5, yellow)
  s.round(-45, 70, 32, 8, 0, 10, blue)
  for (const [x, z, r, color] of [
    [26, 14, 24, red],
    [113, 75, 22, blue],
    [-39, 104, 17, aqua],
    [113, 12, 15, orange],
  ]) {
    s.round(x, 0.6, z, r + 4, r + 4, 1.6, cream, 16)
    s.round(x, 2, z, r, r, 9, color, 16)
    s.round(x, 7, z, r + 0.25, r + 0.25, 3, blue, 16)
    for (let i = 0; i < 16; i++) {
      const p = (t: number): Point => [x + (r + 3) * Math.sin(t), 11, z + (r + 3) * Math.cos(t)]
      s.face(p((i * tau) / 16), p(((i + 1) * tau) / 16), [x, r + 8, z], i % 2 ? wall : color)
    }
    s.round(x, r + 7, z, 1.5, 0, 7, gold)
  }
  for (const side of [-1, 1]) {
    s.box(7 + side * 26, 0.6, 132, 24, 9, 17, red)
    s.box(7 + side * 26, 9, 132, 26, 3, 20, yellow)
  }
  s.box(7, 11, 132, 43, 7, 6, blue)
  for (let i = 0; i < 12; i++) {
    const x = -138 + i * 25
    trees(s, x, 0.5, -139, 13 + (i % 3) * 3)
    if (Math.abs(x) > 52) trees(s, x, 0.5, 139, 15)
  }
  for (let i = 0; i < 7; i++) trees(s, 149, 0.5, -104 + i * 35, 14 + (i % 3) * 3)
}

// Circular bands follow the open, stepped reading room around the library's atrium.
function terrace(s: Site, inner: number, outer: number, y: number, h: number, color: number, end: number) {
  const p = (a: number, r: number, dy: number): Point => [-8 - r * Math.sin(a), y + dy, r * Math.cos(a)]
  const n = Math.ceil((outer * end) / 10)
  for (let i = 0; i < n; i++) {
    const a = (i * end) / n,
      b = ((i + 1) * end) / n
    s.face(p(a, outer, h), p(a, inner, h), p(b, inner, h), color, p(b, outer, h))
    s.face(p(a, outer, 0), p(a, outer, h), p(b, outer, h), color, p(b, outer, 0))
    s.face(p(a, inner, 0), p(b, inner, 0), p(b, inner, h), color, p(a, inner, h))
  }
  s.face(p(0, outer, 0), p(0, inner, 0), p(0, inner, h), color, p(0, outer, h))
  s.face(p(end, outer, 0), p(end, outer, h), p(end, inner, h), color, p(end, inner, 0))
}

export function virgilio(s: Site) {
  const brick = 0xbe6042,
    paving = 0xe39a72,
    glass = 0x37627a,
    water = 0x55b4bd
  s.round(0, -1, 0, 112, 112, 1.6, 0x77a852, 48)
  s.round(-8, 0.6, 0, 91, 91, 1, paving, 48)
  s.round(-8, 1.6, 0, 85, 85, 0.5, water, 48)
  s.round(-8, 2.1, 0, 68, 68, 0.6, paving, 48)
  s.box(39, 0, 0, 96, 2.8, 133, paving)
  s.box(28, 0.6, 82, 35, 1.7, 52, paving)
  s.round(-8, 2.7, 0, 16, 16, 0.7, glass, 32)
  s.round(-8, 3.4, 0, 13, 13, 0.5, water, 32)
  const sweep = Math.PI * 1.35
  terrace(s, 18, 61, 2.7, 7, brick, sweep)
  terrace(s, 18, 59, 9.7, 4, glass, sweep)
  terrace(s, 18, 60, 13.7, 1.6, cream, sweep)
  terrace(s, 18, 51, 15.3, 4, glass, 3.95)
  terrace(s, 18, 52, 19.3, 1.5, paving, 3.95)
  terrace(s, 18, 37, 20.8, 3, brick, 3.72)
  terrace(s, 18, 38, 23.8, 1.4, paving, 3.72)
  terrace(s, 25, 30, 25.2, 0.6, glass, 3.65)
  for (let i = 0; i < 24; i++) {
    const a = (sweep * (i + 0.5)) / 24
    s.box(-8 - 60.8 * Math.sin(a), 4, 60.8 * Math.cos(a), 5, 4, 1, dark, -a)
    s.box(-8 - 51 * Math.sin(a), 15, 51 * Math.cos(a), 0.9, 5, 1.2, paving, -a)
  }
  // Rectangular courtyard, projecting auditorium and concentric reflecting pools.
  for (const x of [0, 75]) {
    s.box(x, 2, 18, 14, 11, 78, brick)
    s.box(x, 13, 18, 15, 1.2, 80, paving)
  }
  for (const z of [-11, 48]) {
    s.box(37, 2, z, 64, 10, 16, glass)
    s.box(37, 12, z, 66, 2, 18, paving)
    for (let i = 0; i < 8; i++) s.box(9 + i * 8, 14, z, 6, 0.5, 10, 0xab684d)
  }
  s.box(37, 2.8, 19, 54, 1, 31, water)
  for (let i = 0; i < 7; i++) s.box(14 + i * 8, 3.8, 19, 0.9, 0.5, 31, cream)
  s.box(54, 2, -42, 51, 14, 36, brick)
  s.box(54, 15, -42, 52, 3, 38, paving, 0, 0.2)
  for (let i = 0; i < 9; i++) s.box(54, 16, -58 + i * 4, 48, 3, 2, cream, 0, 0.2)
  s.round(43, 2.7, 60, 11, 11, 8, brick, 16)
  s.round(43, 10.7, 60, 9, 9, 0.6, glass, 16)
  for (let i = 0; i < 24; i++) {
    const a = ((i + 2) * tau) / 27
    trees(s, 102 * Math.sin(a), 0.6, 102 * Math.cos(a), 10 + (i % 4) * 2)
  }
}

export function dorado(s: Site) {
  const apron = 0xb8bdbe,
    glass = 0x376174,
    roof = 0xeff2f1,
    solar = 0x6383a0
  s.box(0, -2, 0, 680, 2.8, 460, apron)
  // Taxi lanes and the roadway to the terminal.
  for (const side of [-1, 1]) {
    s.box(0, 0.8, side * 210, 680, 0.3, 31, 0x808b93)
    s.box(0, 1.1, side * 210, 680, 0.25, 1.7, yellow)
  }
  s.box(150, 0.8, 55, 380, 1, 133, 0x839f61)
  s.box(139, 1.8, 29, 401, 0.45, 44, dark)
  s.box(139, 2.25, 29, 401, 0.25, 5, 0x8da160)
  s.box(102, 1.9, -14, 300, 0.35, 28, 0x7e8789)
  for (let i = 0; i < 21; i++) s.box(-35 + 14 * i, 2.25, -14, 1, 0.4, 23, wall)
  // Long glazed pier and the return around the domestic stands.
  function hall(x: number, z: number, w: number, d: number, h: number) {
    s.box(x, 0.8, z, w, h, d, glass)
    s.box(x, 5, z, w + 1, 1.5, d + 1, apron)
    s.box(x, h, z, w + 5, 2, d + 5, roof)
    for (let i = 0; i < Math.floor(w / 22); i++) {
      s.box(x - w / 2 + i * 22 + 11, h + 2, z, 19, 0.6, d * 0.63, solar)
      s.box(x - w / 2 + i * 22 + 11, 1, z + d / 2, 2, h, 2, apron)
    }
  }
  hall(0, -115, 570, 36, 18)
  hall(-187, 115, 196, 38, 18)
  hall(-82, 0, 62, 218, 22)
  hall(27, -77, 219, 59, 24)
  hall(-55, 91, 89, 78, 24)
  // Curve the two inner roof corners toward the central arrivals hall.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) * Math.PI) / 20
      const x = -150 + 58 * Math.cos(a),
        z = side * (56 + 58 * Math.sin(a))
      s.box(x, 0.8, z, 38, 17, 11, glass, -side * a)
      s.box(x, 18, z, 43, 2.5, 11, roof, -side * a)
    }
  }
  for (let i = 0; i < 4; i++) {
    const z = -31 + i * 28
    s.box(-82, 22, z, 66, 4, 27, roof)
    s.box(-82, 26, z, 66, 1, 15, 0xdde7ea)
  }
  // Jet bridges and red, blue and gold tail fins along the apron.
  for (let row = 0; row < 3; row++) {
    const side = row === 0 ? -1 : 1
    for (let i = 0; i < (row === 0 ? 11 : 3); i++) {
      const x = -258 + i * 51,
        z = side * (row === 2 ? 62 : 170)
      const dir = row === 2 ? -1 : side
      s.box(x, 1, z, 1.6, 0.5, 47, yellow)
      s.box(x - 5 * dir, 4, z - 27 * dir, 5, 4.3, 22, 0xe6e1d5)
      s.box(x - 5 * dir, 3, z - 17 * dir, 7, 6, 6, 0x75889a)
      if (row === 0 && i === 5) continue
      jet(s, x, z, dir, [red, red, blue, red, orange][(i + row) % 5])
    }
  }
  // Flared glazed crown of the airport's control tower.
  s.round(87, 1.8, 85, 32, 32, 7, glass, 12)
  s.round(87, 8.8, 85, 34, 34, 2, roof, 12)
  s.round(87, 10, 85, 11, 7, 48, 0xd6dcdb, 12)
  s.round(87, 58, 85, 7, 16, 8, apron, 12)
  s.round(87, 66, 85, 16, 19, 9, glass, 12)
  s.round(87, 75, 85, 20, 20, 2.5, roof, 12)
  s.round(87, 77, 85, 1.4, 1, 11, red, 6)
}
