import { planeTree } from './parkTrees.ts'
import { arch, cross, gable, type Point, type Site, tau } from './site.ts'

const lime = 0xf5f2e8,
  ivory = 0xfff9ec,
  ledge = 0xd5cfc2
const iron = 0x262729,
  recess = 0x1d1b1a,
  wood = 0x743e23
const quarry = 0xcb985f,
  travertine = 0xd4bf98

function clock(s: Site, x: number, y: number, z: number) {
  for (let i = 0; i < 48; i++) {
    const at = (r: number, j: number, d: number): Point => [
      x + r * Math.sin((j * tau) / 48),
      y + r * Math.cos((j * tau) / 48),
      z + d,
    ]
    s.face([x, y, z], at(0.88, i + 1, 0), at(0.88, i, 0), ivory)
    s.face(at(0.87, i, 0.02), at(0.87, i + 1, 0.02), at(0.95, i + 1, 0.02), ledge, at(0.95, i, 0.02))
    if (i % 4 === 0) {
      const [a, b] = at(0.74, i, 0)
      s.box(a, b - 0.08, z + 0.045, 0.065, 0.16, 0.05, iron, 0, (-i * tau) / 48)
    }
  }
  s.box(x + 0.19, y + 0.06, z + 0.1, 0.085, 0.65, 0.06, iron, 0, -0.63)
  s.box(x - 0.26, y - 0.06, z + 0.14, 0.068, 0.6, 0.055, iron, 0, 1.07)
  s.oval(x, y, z + 0.17, 0.105, 0.105, 0.055, iron)
}

export function church(s: Site) {
  // The portal and bell tower share an axis to the left of the nave.
  s.box(-6, -2, -64.5, 74, 2.24, 39, 0xb39d83)
  for (let i = 0; i < 4; i++)
    s.box(-7, 0.2 + i * 0.16, -45.18 - i * 0.42, 11.4 - i * 0.22, 0.17, 3.4 - i * 0.38, 0x948778)
  s.box(-4, 0.22, -64.6, 17, 9.45, 38, quarry)
  s.box(-4, 6.56, -45.48, 17.08, 3.18, 0.5, lime)
  gable(s, -1, 9.7, -64.55, 11.55, 38.85, 3.2)
  s.box(-1, 9.6, -45.06, 11.84, 0.28, 0.42, ivory)
  for (const side of [-1, 1])
    s.box(-1 + 2.85 * side, 11.14, -45.06, 6.68, 0.23, 0.48, ivory, 0, -side * 0.507)
  // Ashlar base, stepped stone surrounds and a wrought iron grille.
  for (const x of [-7, 1.2]) {
    const door = x === -7,
      y = door ? 0.84 : 1.89,
      w = door ? 3.55 : 3.03,
      h = door ? 5.12 : 3.86
    arch(s, x, y, -45.5, w + 0.62, h + 0.32, ivory)
    arch(s, x, y, -45.29, w + 0.26, h + 0.13, ledge)
    arch(s, x, y, -45.13, w, h, door ? wood : 0x22323b)
    for (let i = -5; i <= 5; i++) {
      const u = (i * w) / 12
      const length = h - w * 0.5 + Math.sqrt(w * w * 0.25 - u * u)
      if (!door || i % 3 === 0)
        s.box(x + u, y, -44.9, door ? 0.09 : 0.034, length, 0.064, door ? 0x482919 : iron)
    }
    if (door) {
      for (const side of [-1, 1]) {
        s.box(x + side * 2.55, 0.83, -45.23, 0.63, 5.85, 1.03, travertine)
        for (const t of [0.82, 1.19, 5.69, 6.46])
          s.box(x + side * 2.55, t, -45.18, 0.91, 0.21, 1.18, 0xb68a55)
        s.oval(x + side * 0.2, 2.54, -44.82, 0.075, 0.135, 0.085, 0xe7ae55)
      }
      s.box(x, 6.63, -45.15, 7.76, 0.32, 1.67, ivory)
      s.box(-2.75, 5.26, -45.53, 1.36, 0.79, 0.18, 0xe6aa22)
    } else {
      s.box(x, 1.61, -45.2, 3.62, 0.29, 0.91, ivory)
      for (let j = 0; j < 5; j++) s.box(x, y + 0.28 + j * 0.57, -44.86, w, 0.051, 0.055, iron)
    }
  }
  // Whitewashed belfry, the paired windows above the door and three bells.
  s.box(-7, 6.55, -48.38, 7.2, 5.6, 6.87, lime)
  for (const side of [-1, 1]) {
    const x = -7 + side * 0.69
    arch(s, x, 7.34, -44.94, 1.48, 3.05, ledge)
    arch(s, x, 7.37, -44.86, 1.05, 2.76, recess)
    s.box(-7 + side * 2.45, 6.95, -44.83, 0.54, 1.69, 0.53, ivory)
    s.box(-7 + side * 2.45, 8.62, -44.82, 0.73, 0.22, 0.72, ledge)
  }
  s.oval(-7, 10.68, -44.87, 0.32, 0.32, 0.19, iron)
  for (const [base, w, h] of [
    [12, 6.56, 7.52],
    [19.5, 5.88, 6.81],
  ]) {
    s.box(-7, base, -48.38, w, h, w, lime)
    for (const [dy, width, t, tint] of [
      [-0.42, 0.35, 0.35, ledge],
      [-0.07, 0.86, 0.25, ivory],
      [0.18, 0.31, 0.19, lime],
    ]) {
      s.box(-7, base + dy, -48.38, w + width, t, w + width, tint)
    }
    for (let j = 0; j < 4; j++) {
      const yaw = (j * Math.PI) / 2,
        c = Math.cos(yaw),
        sn = Math.sin(yaw)
      const upper = base > 16,
        n = upper ? 3 : 2
      for (let i = 0; i < n; i++) {
        const u = (i - (n - 1) * 0.5) * (upper ? 1.24 : 2.53)
        const x = -7 + u * c + w * 0.5 * sn,
          z = -48.38 - u * sn + w * 0.5 * c
        const span = upper ? 0.87 : 1.14,
          height = upper ? 3.61 : 4.53
        arch(s, x, base + 1.08, z, span + 0.32, height + 0.18, ivory, yaw, 0.25)
        arch(s, x + 0.105 * sn, base + 1.13, z + 0.105 * c, span, height, 0x202023, yaw, 0.17)
        s.box(x + 0.12 * sn, base + 0.91, z + 0.12 * c, span + 0.41, 0.18, 0.54, ledge, yaw)
        if (upper) {
          s.round(x + 0.2 * sn, base + 1.38, z + 0.2 * c, 0.34, 0.14, 0.57, 0x937035, 12)
          s.box(x + 0.2 * sn, base + 1.95, z + 0.2 * c, 0.056, 1.65, 0.051, iron, yaw)
        } else
          for (let k = 0; k < 7; k++)
            s.box(x + 0.21 * sn, base + 3.6 + k * 0.18, z + 0.21 * c, span, 0.092, 0.07, 0x494443, yaw)
      }
    }
  }
  s.box(-7, 25.95, -48.38, 6.23, 0.36, 6.19, ivory)
  gable(s, -7, 26.29, -48.38, 6.4, 6.56, 1.75)
  for (const side of [-1, 1]) {
    s.box(-7 + side * 1.55, 27.09, -45.03, 3.75, 0.25, 0.51, ivory, 0, -side * 0.5)
    s.round(-7 + side * 2.72, 26.3, -45.56, 0.26, 0.18, 0.63, ledge)
    s.oval(-7 + side * 2.72, 27, -45.56, 0.235, 0.235, 0.235, ivory)
  }
  clock(s, -7, 25.46, -44.97)
  s.round(-7, 27.94, -48.38, 0.56, 0.45, 0.62, ivory)
  cross(s, -7, 28.5, -48.38, 1.5)
  // The ochre two-storey building on the left and single-storey parish wing.
  for (const side of [-1, 1]) {
    const left = side < 0,
      x = left ? -27 : 17.4,
      w = left ? 29 : 25.75,
      h = left ? 10.76 : 6.64
    const paint = left ? 0xe2cfaa : 0xece3ce
    s.box(x, 0.24, -54.81, w, h, 18.25, paint)
    s.box(x, 0.22, -45.59, w, 0.68, 0.4, 0xa9947b)
    s.box(x, h - 0.42, -45.49, w, 0.41, 0.58, ivory)
    s.box(x, h + 0.2, -54.81, w + 0.36, 0.45, 18.55, 0xab4d2c)
    for (let j = -2; j <= 2; j++) {
      const u = x + (j * w) / 5
      for (let k = 0; k < (left ? 2 : 1); k++) {
        const y = 1.27 + k * 4.69
        arch(s, u, y - 0.12, -45.61, 2.03, 3.36, ivory)
        arch(s, u, y, -45.52, 1.72, 3.04, left ? 0x333235 : wood)
        for (let b = -1; b <= 1; b++) s.box(u + 0.37 * b, y, -45.28, 0.047, 2.75, 0.06, 0x422e22)
        s.box(u, y - 0.19, -45.39, 2.31, 0.19, 0.57, ivory)
      }
      s.box(u + w * 0.49, 0.83, -45.62, 0.43, h - 0.98, 0.48, travertine)
    }
    if (left) s.box(x, 5.23, -45.6, w, 0.31, 0.69, travertine)
  }
}

export function bench(s: Site, x: number, z: number, side: number) {
  for (const dx of [-0.86, 0.86]) {
    for (const dz of [-0.21, 0.21]) s.box(x + dx, 0.24, z + dz, 0.065, 0.53, 0.074, iron)
    s.box(x + dx, 0.73, z + side * 0.25, 0.063, 0.59, 0.07, iron)
  }
  for (let k = -2; k <= 2; k++) s.box(x, 0.74, z + 0.12 * k, 2.18, 0.081, 0.1, wood)
  for (let k = 0; k < 3; k++) s.box(x, 0.86 + k * 0.16, z + side * 0.26, 2.18, 0.135, 0.08, wood)
}

export function lamppost(s: Site, x: number, z: number) {
  s.round(x, 0.21, z, 0.19, 0.14, 0.64, iron)
  s.round(x, 0.82, z, 0.087, 0.057, 3.96, iron, 8)
  s.box(x, 4.18, z, 1.62, 0.074, 0.08, iron)
  for (const side of [-1, 1]) {
    const u = x + side * 0.69
    s.box(x + side * 0.31, 3.91, z, 0.74, 0.063, 0.07, iron, 0, side * 0.72)
    s.round(u, 4.21, z, 0.13, 0.24, 0.54, 0xffedbb, 6)
    s.round(u, 4.74, z, 0.31, 0.055, 0.23, iron, 6)
    for (const k of [-1, 1]) s.box(u + 0.16 * k, 4.2, z, 0.03, 0.56, 0.037, iron, 0, -k * 0.18)
  }
}

export function usaquen(s: Site) {
  church(s)
  s.box(0, -1, -1, 66, 1.23, 62, 0xb48768)
  for (const x of [-10.45, -3.55, 18.48]) s.box(x, 0.22, -1, 0.34, 0.026, 61.6, travertine)
  for (const side of [-1, 1]) {
    const x = side < 0 ? -20 : 9,
      w = side < 0 ? 18 : 23
    for (const z of [-16.85, 14.85]) {
      if (z > 0 && side < 0) continue
      s.box(x, 0.215, z, w, 0.135, 23.8, 0xc3ae91)
      s.box(x, 0.34, z, w - 0.44, 0.063, 23.36, 0x729458)
      for (const u of [-1, 1]) {
        planeTree(s, x + u * w * 0.28, z - 5.9 * u, 10.5 + Math.cos(x + z * u) * 2.2)
        for (let i = 0; i < 7; i++)
          s.cluster(
            x + u * (w * 0.5 - 0.87),
            0.62,
            z + 7.3 + i * 0.57,
            0.52,
            0.41 + 0.09 * Math.sin(i),
            0.46,
            i % 3 ? 0x548041 : 0x638d4a,
          )
      }
      bench(s, x - 2, z + Math.sign(z) * -12.35, Math.sign(z))
      bench(s, x + 2, z + Math.sign(z) * -12.35, Math.sign(z))
    }
    for (const z of [-27, -6, 7, 24]) lamppost(s, -7 + side * 3.95, z)
    for (const z of [-22, -9, 9, 22]) planeTree(s, 26 + side * 2.6, z, 11.4 + 0.082 * z)
  }
  for (const x of [-25, 10, 25]) lamppost(s, x, -30)
  // West court, open along the path to the parish entrance.
  s.box(-19.8, 0.215, 14.9, 18.8, 0.085, 24.8, 0x867c73)
  const line = 0xd7d0bc
  for (const side of [-1, 1]) {
    s.box(-19.8 + side * 7.5, 0.3, 14.9, 0.094, 0.018, 22, line)
    s.box(-19.8, 0.3, 14.9 + side * 11, 15, 0.018, 0.094, line)
    const z = 14.9 + side * 11.45
    s.round(-19.8, 0.29, z, 0.083, 0.075, 3.19, iron)
    s.box(-19.8, 2.81, z - side * 0.22, 1.7, 1.02, 0.075, ivory)
    s.box(-19.8, 3, z - side * 0.56, 0.46, 0.06, 0.46, 0x95311a)
    for (const k of [-1, 1]) s.box(-19.8 + k * 2.05, 0.3, z - side * 2.72, 0.09, 0.018, 4.55, line)
    s.box(-19.8, 0.3, z - side * 5, 4.18, 0.018, 0.092, line)
  }
  s.box(-19.8, 0.3, 14.9, 15, 0.017, 0.086, line)
  for (let j = 0; j < 32; j++) {
    const a = (tau * j) / 32
    s.box(-19.8 + 1.85 * Math.sin(a), 0.301, 14.9 + 1.85 * Math.cos(a), 0.38, 0.017, 0.091, line, a)
  }
  // Flower beds around the grass plots.
  for (const [x, z] of [
    [-20, -5.6],
    [9, -5.6],
    [9, 3.85],
  ]) {
    for (let i = 0; i < 22; i++) {
      const u = x + i * 0.54 - 5.7
      s.cluster(u, 0.59, z, 0.41, 0.32, 0.51, i % 3 ? 0x385535 : 0x556d34)
      for (let k = 0; k < 3; k++)
        s.oval(
          u + Math.sin(4 * i + k) * 0.18,
          0.91 + 0.06 * Math.cos(i * k),
          z + 0.19 * k - 0.2,
          0.086,
          0.069,
          0.078,
          i % 4 ? 0xc54750 : 0xf1bf69,
        )
    }
  }
}
