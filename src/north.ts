import {
  type Site,
  arch,
  cross,
  dark,
  gable,
  gold,
  red,
  spire,
  stone,
  tau,
  tile,
  trees,
  wall,
} from './site.ts'

const cedar = 0x6f402d
const sandstone = 0xe8c89a

export function usaquen(s: Site) {
  // Santa Bárbara sits on the east side of a leafy market square.
  const ochre = 0xffbd4a
  s.box(0, -3, 0, 120, 3.45, 140, 0xd9b482)
  s.box(0, 0.45, -14, 55, 0.3, 7, stone)
  s.box(2, 0.5, -39, 27, 10, 45, ochre)
  gable(s, 2, 10.5, -39, 29, 47, 7)
  s.face([-11.5, 10.5, -15.45], [15.5, 10.5, -15.45], [2, 17.1, -15.45], ochre)
  s.box(2, 0.75, -15.7, 8.8, 13.1, 1.9, wall)
  arch(s, 2, 0.75, -14.73, 6.4, 8.4, ochre)
  arch(s, 2, 0.75, -14.51, 5.2, 7.7, cedar)
  s.oval(2, 11.4, -14.6, 1.46, 1.46, 0.4, dark)
  cross(s, 2, 17.2, -16, 3)
  for (const side of [-1, 1]) {
    s.box(2 + side * 9.7, 3.3, -16.47, 3, 5, 0.4, dark)
    s.box(2 + side * 9.7, 8.3, -16.47, 4, 0.5, 0.9, wall)
    for (let j = 0; j < 5; j++) s.box(2 + side * 13.5, 3, -23 - j * 8, 0.3, 5, 3, dark)
  }
  // Octagonal bell tower, balcony, domed tile cap and white cornices.
  s.box(-15, 0.6, -20, 9.4, 17, 10, ochre)
  s.box(-15, 8.3, -14, 10, 0.65, 3, cedar)
  s.box(-15, 12.6, -14, 10, 0.62, 3.8, tile)
  for (const dx of [-3.6, 0, 3.6]) s.box(-15 + dx, 8.7, -12.8, 0.38, 4, 0.38, cedar)
  for (const dx of [-2.2, 2.2]) arch(s, -15 + dx, 9, -15, 2, 3.5)
  s.round(-15, 17, -20, 5, 5, 8, ochre, 8)
  for (const y of [17, 24]) s.round(-15, y, -20, 5.6, 5.6, 0.8, wall, 8)
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * tau) / 8
    s.box(-15 + 4.62 * Math.sin(a), 18.5, -20 + 4.62 * Math.cos(a), 2.2, 4.4, 0.24, dark, a)
  }
  s.round(-15, 24.8, -20, 4.9, 2.4, 2.8, 0xa24a39, 8)
  cross(s, -15, 27.6, -20, 2.4)

  // Low tiled shops, stalls, and intersecting paths beneath the trees.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = i * 25 - 50,
        h = [8, 11, 7, 9, 8][i]
      s.box(side * 50, 0.45, z, 18, h, 24, i % 2 ? wall : 0xe9a66b)
      gable(s, side * 50, h + 0.45, z, 19, 25, 3)
      for (const offset of [-7, 0, 7]) s.box(side * 41, 0.45, z + offset, 0.5, h * 0.62, 3.2, cedar)
    }
    for (const z of [12, 45]) {
      s.box(side * 17, 0.45, z, 23, 0.2, 23, 0x80aa57)
      s.box(side * 17, 0.65, z, 33, 0.12, 3, stone, (-side * (z === 12 ? 1 : -1) * Math.PI) / 4)
      for (const dx of [-1, 1]) {
        trees(s, side * 17 + dx * 7, 0.65, z - dx * side * (z === 12 ? 1 : -1) * 7, 12 + dx * 3)
      }
    }
    for (let i = 0; i < 8; i++) {
      const z = 1 + i * 8
      s.box(side * 36, 0.45, z, 4, 2.8, 6, wall)
      gable(s, side * 36, 3.25, z, 5, 7, 1.4)
      if (i % 2) s.box(side * 36, 3.3, z, 5.4, 1.4, 7, i % 4 === 1 ? gold : 0x309b8b)
    }
  }
  s.round(0, 0.45, 28, 7, 7, 0.5, stone)
  s.round(0, 0.95, 28, 2.8, 2, 3.8, 0xab8456)
}

function lancet(s: Site, x: number, y: number, z: number, w: number, h: number, color = dark) {
  const top = y + h - w * 0.75
  s.box(x, y, z, w, top - y, 0.5, color)
  s.face([x - w / 2, top, z + 0.25], [x + w / 2, top, z + 0.25], [x, y + h, z + 0.25], color)
}

function pinnacle(s: Site, x: number, y: number, z: number, r: number, h: number) {
  s.round(x, y, z, r, r * 0.8, h * 0.35, sandstone, 8)
  s.round(x, y + h * 0.35, z, r * 1.12, r * 1.12, h * 0.08, stone, 8)
  s.round(x, y + h * 0.43, z, r, 0, h * 0.57, 0xe1c399, 8)
}

export function lourdes(s: Site) {
  // Brick plaza and stepped sandstone forecourt.
  s.box(0, -3, 0, 110, 3.4, 150, 0xb8694f)
  for (let i = -2; i <= 2; i++) s.box(i * 20, 0.4, 38, 0.6, 0.12, 72, stone)
  for (let i = 0; i < 4; i++) s.box(0, 0.4, i * 20 + 6, 110, 0.11, 0.6, stone)
  for (let i = 0; i < 5; i++) s.box(0, 0.4 + i * 0.35, -23, 60 - i * 2, 0.36, 85 - i * 2, stone)
  s.box(0, 2, -34, 22, 29, 66, sandstone)
  gable(s, 0, 31, -34, 23, 67, 7)
  s.round(0, 2, -64, 10, 10, 25, sandstone, 10)
  s.round(0, 27, -64, 10.5, 0.2, 7, tile, 10)
  for (const side of [-1, 1]) {
    s.box(side * 15.5, 2, -31, 10, 16, 58, sandstone)
    gable(s, side * 15.5, 18, -31, 12, 59, 4.5)
    for (let i = 0; i < 6; i++) {
      const z = -8 - i * 10
      s.box(side * 20.5, 5, z, 0.6, 9, 3, dark)
      s.box(side * 11, 23, z, 0.5, 5, 3.8, dark)
      s.box(side * 21, 2, z - 4, 2.3, 16, 2, stone)
      s.box(side * 11, 21, z - 4, 2, 11, 2, stone)
      pinnacle(s, side * 11, 32, z - 4, 1.35, 5)
    }
    s.box(side * 14, 2, 0, 14, 21, 10, sandstone)
    gable(s, side * 14, 23, 0, 14, 10, 9)
    lancet(s, side * 14, 2.1, 5.1, 6, 11, cedar)
    lancet(s, side * 14, 14, 5.1, 5, 8)
    for (const x of [7, 20]) {
      s.round(side * x, 2, 5, 2.4, 2.1, 23, sandstone, 8)
      pinnacle(s, side * x, 25, 5, 2.3, x === 7 ? 19 : 12)
    }
    for (const z of [24, 43, 63]) trees(s, side * 37, 0.4, z, z === 43 ? 18 : 13)
    for (const z of [-56, -34, -12]) trees(s, side * 32, 0.4, z, 15)
  }
  // Single central clock tower with paired lancets and four tall corner pinnacles.
  s.box(0, 2, 2, 16, 53, 17, sandstone)
  for (const y of [6, 11, 16]) s.box(0, y, 2, 16.6, 1.2, 17.5, 0xba8551)
  for (const y of [29, 51, 55]) s.box(0, y, 2, 18, 1.5, 19, stone)
  lancet(s, 0, 2.16, 11, 8, 13, cedar)
  lancet(s, 0, 16, 11, 6, 11)
  for (const side of [-1, 1]) {
    for (const dir of [-1, 1]) {
      s.box(side * 7.5, 2, 2 + dir * 8, 2, 55, 2, stone)
      pinnacle(s, side * 7.5, 57, 2 + dir * 8, 2.1, 21)
      lancet(s, side * 2.8, 31, dir * 8.54 + 2, 3.7, 17)
      s.box(side * 8, 31, 2 + dir * 3, 0.4, 15, 3.2, dark)
    }
    s.oval(0, 49, 2 + side * 8.6, 2.1, 2.1, 0.5, wall)
    s.box(0, 49, 2 + side * 9.1, 0.35, 1.8, 0.25, dark)
    s.box(0, 48.8, 2 + side * 9.1, 2.7, 0.35, 0.25, dark)
  }
  s.box(0, 56, 2, 13, 7, 14, stone)
  for (let i = -2; i <= 2; i++) {
    for (const side of [-1, 1]) {
      s.box(i * 2.45, 57, 2 + side * 7, 1.1, 4, 0.3, cedar)
      s.box(side * 6.5, 57, 2 + i * 2.6, 0.3, 4, 1.1, cedar)
    }
  }
  s.box(0, 63, 2, 14, 0.8, 15, sandstone)
}

// Two slopes and exposed ribs give the atria their folded glass profile.
function skylight(s: Site, x: number, z: number, length: number, yaw: number) {
  const c = Math.cos(yaw),
    sn = Math.sin(yaw)
  const point = (u: number, v: number, h: number): [number, number, number] => [
    x + u * c + v * sn,
    h,
    z + v * c - u * sn,
  ]
  const l = length / 2
  for (const side of [-1, 1]) {
    s.face(
      point(l * side, 0, 30),
      point(-l * side, 0, 30),
      point(-l * side, 12 * side, 18),
      side > 0 ? 0x88c9d2 : 0x69a4b4,
      point(l * side, 12 * side, 18),
    )
    s.face(point(l * side, -12 * side, 18), point(l * side, 0, 30), point(l * side, 12 * side, 18), 0x73b7c2)
  }
  s.box(x, 29.9, z, length, 1, 1, wall, yaw)
  for (let i = -l + 5; i < l; i += 10) {
    for (const side of [-1, 1]) {
      const [u, , v] = point(i, side * 6, 24)
      s.box(u, 23.8, v, 17, 0.65, 0.7, wall, yaw - Math.PI / 2, (-side * Math.PI) / 4)
    }
  }
}

export function unicentro(s: Site) {
  const glass = 0x327588
  s.box(0, -3, 0, 350, 3.3, 240, 0x676975)
  s.box(0, 0.3, -16, 312, 0.4, 174, stone)
  s.box(0, 0.7, -17, 299, 15.4, 166, wall)
  s.box(0, 15.9, -17, 302, 2.4, 168, 0xebeae2)
  s.box(0, 17.9, -17, 294, 0.6, 161, 0xa9abad)
  s.box(0, 1, 66, 295, 5, 0.6, glass)
  s.box(0, 12, 66, 295, 3, 0.6, glass)
  for (const side of [-1, 1]) {
    const x = side * 104
    s.box(x, 0.7, 43, 66, 24, 53, wall)
    s.box(x, 1, 69.6, 66, 5, 0.4, side === 1 ? gold : red)
    s.box(x, 24, 43, 67, 1.6, 54, 0xb9bdc4)
    for (let i = -2; i <= 2; i++) {
      s.box(x + i * 12, 6, 69.7, 0.85, 19, 0.45, i % 2 ? gold : red, 0, -i * 0.12)
    }
    // Front entry canopies and service blocks at the rear.
    s.box(side * 42, 5, 70, 30, 1.8, 12, red)
    s.box(side * 116, 18, -70, 61, 10, 55, wall)
    for (const z of [-90, -43, 4, 52, 99]) {
      trees(s, side * 166, 0.3, z, 10)
    }
  }
  skylight(s, -84, -17, 85, -0.4)
  skylight(s, 0, -17, 86, 0.4)
  skylight(s, 84, -17, 85, -0.4)
  for (let i = 0; i < 4; i++) {
    const x = i * 84 - 126,
      z = i % 2 ? -1 : -33
    s.round(x, 18, z, 24, 1, 20, 0x97d6db, 4)
    s.round(x, 35, z, 4.8, 0.2, 3.9, wall, 4)
  }
  for (const x of [-42, 42]) {
    skylight(s, x, x < 0 ? -39 : 5, 73, Math.PI / 2)
  }
  s.box(0, 18, -77, 28, 5, 21, wall)
  spire(s, 0, 23, -77, 24)
  for (let i = 0; i < 8; i++) {
    s.box(i * 11 - 38, 18, 48, 7, 3.8, 8, 0xcdd4ce)
    s.round(i * 11 - 38, 21.8, 48, 2.6, 2.6, 0.5, dark)
  }
  const cars = [wall, red, dark, gold, 0x72829a, 0xc6ced1, glass]
  for (const z of [89, 107]) {
    s.box(0, 0.3, z, 323, 0.15, 0.55, stone)
    for (let i = 0; i < 40; i++) {
      if (i % 7 === 0 || i === 19) continue
      s.box(-156 + i * 8, 0.4, z + (i % 2 ? 3 : -3), 3.8, 2.1, 6, cars[(i + z) % cars.length])
    }
  }
}
