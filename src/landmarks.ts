import * as THREE from 'three'

type Point = [number, number, number]
const tau = Math.PI * 2
const cube = new THREE.BoxGeometry()
const crown = new THREE.DodecahedronGeometry(1)
const wall = 0xfff7de,
  tile = 0xc4633f,
  stone = 0xd9c7a6,
  dark = 0x364555
const gold = 0xeab755,
  red = 0xd74533

// Bake each site into one flat-shaded mesh. Architectural dimensions use
// metres, with y measured from the foot of each solid and +Z facing the plaza.
class Site {
  private vertices: number[] = []
  private colors: number[] = []
  private tint = new THREE.Color()
  private vertex = new THREE.Vector3()
  private transform = new THREE.Matrix4()

  private add(geometry: THREE.BufferGeometry, color: number) {
    const pos = geometry.getAttribute('position')
    const index = geometry.index
    const { r, g, b } = this.tint.setHex(color)
    for (let i = 0; i < (index?.count ?? pos.count); i++) {
      const p = this.vertex.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(this.transform)
      this.vertices.push(p.x, p.y, p.z)
      this.colors.push(r, g, b)
    }
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, yaw = 0, roll = 0) {
    this.transform
      .makeRotationFromEuler(new THREE.Euler(0, yaw, roll, 'YXZ'))
      .scale(this.vertex.set(w, h, d))
      .setPosition(x, y + h / 2, z)
    this.add(cube, color)
  }

  round(x: number, y: number, z: number, bottom: number, top: number, h: number, color: number, sides = 12) {
    this.transform.makeTranslation(x, y + h / 2, z)
    this.add(new THREE.CylinderGeometry(top, bottom, h, sides), color)
  }

  oval(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number) {
    this.transform.makeScale(rx, ry, rz).setPosition(x, y, z)
    this.add(crown, color)
  }

  face(a: Point, b: Point, c: Point, color: number, d?: Point) {
    const { r, g, b: blue } = this.tint.setHex(color)
    this.vertices.push(...a, ...b, ...c)
    this.colors.push(r, g, blue, r, g, blue, r, g, blue)
    if (d) {
      this.vertices.push(...a, ...c, ...d)
      this.colors.push(r, g, blue, r, g, blue, r, g, blue)
    }
  }

  build() {
    const mesh = new THREE.BufferGeometry()
    mesh.setAttribute('position', new THREE.Float32BufferAttribute(this.vertices, 3))
    mesh.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    mesh.computeVertexNormals()
    const group = new THREE.Group()
    group.add(new THREE.Mesh(mesh, new THREE.MeshLambertMaterial({ vertexColors: true })))
    return group
  }
}

function trees(s: Site, x: number, y: number, z: number, h: number) {
  s.box(x, y, z, h * 0.1, h * 0.6, h * 0.1, 0x76604a)
  s.oval(x, y + h * 0.65, z, h * 0.31, h * 0.43, h * 0.29, 0x47734b)
  s.oval(x + h * 0.09, y + h * 0.78, z, h * 0.22, h * 0.34, h * 0.24, 0x7c994e)
}

function spire(s: Site, x: number, y: number, z: number, height: number) {
  for (let i = 0; i < 8; i++) {
    const radius = (10 - i) * height * 0.0024
    s.round(x, y + (i * height) / 8, z, radius, radius * 0.9, height / 8, i % 2 ? red : wall, 6)
  }
  s.oval(x, y + height, z, 0.6, 0.6, 0.6, red)
}

function cross(s: Site, x: number, y: number, z: number, h: number) {
  s.box(x, y, z, h / 8, h, h / 8, gold)
  s.box(x, y + 0.62 * h, z, h * 0.63, h / 8, h / 8, gold)
}

function gable(s: Site, x: number, y: number, z: number, w: number, d: number, rise: number) {
  const left = x - w / 2,
    right = x + w / 2,
    back = z - d / 2,
    front = z + d / 2
  const a: Point = [left, y, front],
    b: Point = [right, y, front],
    peak: Point = [x, y + rise, front]
  const c: Point = [right, y, back],
    e: Point = [left, y, back],
    ridge: Point = [x, y + rise, back]
  s.face(a, b, peak, wall)
  s.face(c, e, ridge, wall)
  s.face(a, peak, ridge, tile, e)
  s.face(peak, b, c, tile, ridge)
  s.box(x, y + rise - 0.15, z, 0.6, 0.42, d, 0x9e462e)
}

function arch(s: Site, x: number, y: number, z: number, w: number, h: number, color = dark) {
  s.box(x, y, z, w, h - w / 2, 0.38, color)
  s.oval(x, y + h - w / 2, z, w * 0.53, w * 0.53, 0.33, color)
}

function monserrate(s: Site) {
  // Tiered retaining walls sit below the local summit so the platform can
  // intersect the hillside even when the approach drops steeply away.
  s.box(0, -17, 0, 94, 18, 116, 0x8f806a)
  s.box(0, 1, 0, 95, 0.5, 117, 0xb5a78d)
  s.box(0, 1.5, -15, 65, 4, 78, 0xc5ac8c)
  s.box(0, 5.5, -15, 66, 0.6, 79, stone)
  for (let i = 0; i < 12; i++) s.box(0, 1.5, 24.5 + i * 1.35, 28, (12 - i) * 0.38, 1.38, i % 2 ? stone : wall)
  for (const side of [-1, 1]) {
    s.box(side * 23, 1.5, 39, 15, 0.6, 24, 0x709043)
    for (let i = 0; i < 10; i++) {
      trees(s, side * (36 + (i % 2) * 4), 1.5, -49 + i * 11, 7 + (i % 4) * 2)
    }
    for (const z of [29, 43]) trees(s, side * 23, 2, z, 8)
    s.box(side * 11.5, 6, -13, 7, 9.5, 44, wall)
    gable(s, side * 11.5, 15.5, -13, 8, 45, 1.6)
    for (let i = 0; i < 6; i++) {
      s.box(side * 15, 9, 4 - 7 * i, 0.42, 5.2, 2.4, dark)
      s.box(side * 15, 6, 7.5 - 7 * i, 1.25, 9.5, 1.1, stone)
    }
    arch(s, side * 10, 6, 9, 3.2, 6.3)
  }
  s.box(0, 6, -14, 17, 14, 46, wall)
  gable(s, 0, 20, -14, 18, 47, 4.6)
  s.round(0, 6, -36, 8.5, 8.5, 13, wall)
  s.round(0, 19, -36, 9, 0, 5, tile)
  // Projecting single bell tower, arched portals and octagonal lantern.
  s.box(0, 6, 10, 11, 18, 7, wall)
  for (const side of [-1, 1]) s.box(side * 4.9, 6, 13.6, 1.3, 18, 1.3, stone)
  arch(s, 0, 6, 13.6, 6.2, 9, 0xb19374)
  arch(s, 0, 6, 14, 5, 8.2, 0x553b31)
  s.oval(0, 19, 13.6, 2.2, 2.2, 0.4, dark)
  s.box(0, 23.6, 10, 12, 1, 9, stone)
  s.box(0, 24.6, 10, 8, 8.4, 7.7, wall)
  arch(s, 0, 25.3, 13.9, 3.7, 6.7)
  for (const side of [-1, 1]) s.box(side * 4, 25.4, 10, 0.4, 5.6, 3.5, dark)
  s.box(0, 33, 10, 9.4, 0.9, 9, stone)
  s.round(0, 33.9, 10, 4.8, 1.2, 4.2, 0xe8e0c8, 8)
  cross(s, 0, 38, 10, 4.7)
  spire(s, -25, 6, -40, 58)
  spire(s, -19, 6, -46, 39)
  spire(s, 24, 6, -33, 46)
  for (const x of [-24, 24]) {
    s.box(x, 6, -12, 10, 5, 22, wall)
    gable(s, x, 11, -12, 11, 23, 3)
  }
}

function colpatria(s: Site) {
  const glass = 0x39505d,
    concrete = 0xd5c4a6
  s.box(0, 0, 0, 70, 1.2, 60, stone)
  s.box(0, 1.2, 0, 60, 13.8, 49, glass)
  for (const y of [5, 9, 13, 15]) s.box(0, y, 0, 64, 1.2, 53, concrete)
  s.box(0, 16, 0, 36.8, 172, 36.8, glass)
  for (let floor = 0; floor < 47; floor++) {
    s.box(0, 17 + floor * 3.65, 0, 37, 0.54, 37, 0x1f3442)
  }
  for (const side of [-1, 1]) {
    for (let i = -7; i <= 7; i++) {
      const offset = 2.56 * i
      s.box(side * 18.6, 15, offset, 1.1, 174, 1.02, concrete)
      s.box(offset, 15, side * 18.6, 1.02, 174, 1.1, concrete)
    }
    for (const x of [-30, 30]) trees(s, x, 1.2, side * 26, 6.8)
  }
  s.box(0, 188, 0, 38.3, 2, 38.3, concrete)
  s.box(0, 190, 0, 35, 0.3, 35, 0x73828a)
  s.box(-5, 190, -5, 16, 4.2, 14, stone)
  spire(s, -4, 194.2, -5, 17)
  spire(s, 11, 190, 10, 13)
}

function bacata(s: Site) {
  s.box(0, 0, 0, 112, 2, 66, stone)
  s.box(0, 2, 0, 106, 15, 59, dark)
  for (let i = 0; i < 4; i++) s.box(0, 4 + 4.3 * i, 0, 109, 1.2, 63, 0xc9beb2)
  s.box(0, 17.8, 0, 106, 0.45, 58, 0x889954)
  // Offset glazed volumes step back into a succession of roof terraces.
  function volume(x: number, z: number, w: number, d: number, bottom: number, top: number, glass: number) {
    s.box(x, bottom, z, w, top - bottom, d, glass)
    const floors = Math.round((top - bottom) / 3.2)
    for (let i = 0; i < floors; i++) {
      const y = bottom + (i * (top - bottom)) / floors
      s.box(x, y, z, w + 0.52, 0.55, d + 0.52, 0x2b485b)
    }
    for (const side of [-1, 1]) {
      s.box(x + side * (w / 2 - 2), bottom, z, 1.75, top - bottom, d + 1, 0xc9d5d4)
      s.box(x, bottom, z + side * (d / 2 - 1.8), w + 1, top - bottom, 1.25, 0x91a7b2)
    }
    s.box(x, top - 1.3, z, w + 1.1, 1.3, d + 1.1, 0xd8ded8)
    s.box(x, top, z, w - 2, 0.25, d - 2, 0x79918f)
  }
  volume(-27, -5, 42, 40, 18, 98, 0x508199)
  volume(-24, -7, 36, 36, 98, 143, 0x5f94a6)
  volume(-21, -8, 30, 30, 143, 167, 0x46758f)
  volume(22, 3, 47, 42, 18, 119, 0x43667f)
  volume(25, 5, 40, 38, 119, 184, 0x4e839c)
  volume(28, 6, 32, 32, 184, 216, 0x6194a9)
  s.box(16, 18, 24.2, 9, 166, 1.5, 0x729cae)
  s.box(35, 18, -18, 10, 101, 2, 0x2a475f)
  s.box(35, 119, -14, 10, 65, 2, 0x2a475f)
  s.box(31, 216, 6, 14, 2.4, 13, 0xc5cdca)
  spire(s, 31, 218.4, 6, 21)
}

function bolivar(s: Site) {
  // The cathedral occupies one side of a broad stone square.
  const ochre = 0xd3995b,
    paving = 0xc5b6a4
  s.box(0, 0, 0, 160, 0.5, 200, paving)
  for (let i = -5; i <= 5; i++) s.box(i * 14, 0.5, 39, 0.8, 0.04, 120, stone)
  for (let i = -1; i <= 7; i++) s.box(0, 0.54, i * 13, 152, 0.04, 0.8, stone)
  for (let i = 0; i < 6; i++) s.box(0, 0.5, -16 - i, 149, (i + 1) * 0.42, 1.04, 0xe3d2b6)
  s.box(0, 0.5, -60, 149, 2.6, 77, stone)
  s.box(-7, 3, -61, 48, 16, 66, wall)
  gable(s, -7, 19, -61, 49, 67, 7)
  s.round(-7, 20, -68, 11, 11, 8, ochre)
  s.round(-7, 28, -68, 12, 9, 6, tile)
  s.round(-7, 34, -68, 9, 2, 5, tile)
  cross(s, -7, 39, -68, 4.8)
  s.box(-7, 3, -28, 49, 19, 7, ochre)
  gable(s, -7, 22, -28, 33, 7, 7)
  s.box(-7, 17.1, -24, 50, 1.3, 2.2, wall)
  for (const offset of [-12, 0, 12]) {
    arch(s, offset - 7, 3, -24.5, 6, offset === 0 ? 11 : 9)
    for (const side of [-1, 1]) s.round(offset - 7 + side * 4, 3, -24, 0.85, 0.78, 14, wall, 8)
  }
  s.oval(-7, 21, -24.4, 2, 2, 0.35, dark)
  cross(s, -7, 29, -28, 5)
  for (const x of [-28, 14]) {
    s.box(x, 3, -28, 10, 18, 11, ochre)
    for (const tier of [21, 31]) {
      s.box(x, tier, -28, 9, 10, 9, ochre)
      s.box(x, tier, -28, 11.5, 1.4, 11.5, wall)
      arch(s, x, tier + 2, -23.4, 4.5, 6.8)
      for (const sign of [-1, 1]) {
        s.box(x + sign * 4.5, tier + 2, -28, 0.4, 5.8, 4, dark)
        s.box(x + sign * 4.2, tier + 1, -23.5, 1.2, 9, 1.2, wall)
      }
    }
    s.box(x, 41, -28, 11, 1.3, 11, wall)
    s.round(x, 42.3, -28, 5.5, 3.9, 3.8, 0x8a9993)
    s.round(x, 46.1, -28, 3.9, 0.9, 3.3, 0x8a9993)
    cross(s, x, 49.4, -28, 4.6)
  }
  for (const [x, width] of [
    [-54, 37],
    [45, 55],
  ]) {
    s.box(x, 3, -52, width, 10, 54, wall)
    gable(s, x, 13, -52, width + 1, 55, 4)
    for (let i = 4; i < width; i += 6) arch(s, x - width / 2 + i, 3, -25, 3, 7)
  }
  // Bronze figure and raised plinth at the heart of the plaza.
  s.box(0, 0.5, 40, 13, 1.2, 13, stone)
  s.box(0, 1.7, 40, 7, 1.2, 7, dark)
  s.box(0, 2.9, 40, 4, 5, 4, stone)
  s.round(0, 7.9, 40, 1.5, 0.9, 4.1, dark)
  s.oval(0, 12.5, 40, 0.65, 0.9, 0.68, dark)
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 5; i++) trees(s, sign * 74, 0.5, i * 23, 7 + (i % 2))
  }
}

function guadalupe(s: Site) {
  s.box(0, -11, 0, 56, 13, 66, 0x998c78)
  s.box(0, 2, 0, 56, 0.8, 66, stone)
  s.box(0, 2.8, -6, 18, 7.2, 34, wall)
  gable(s, 0, 10, -6, 19, 35, 3)
  arch(s, 0, 2.8, 11.1, 4, 6)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) trees(s, side * 21, 2.8, -24 + i * 12, 7 + (i % 3))
    s.box(side * 12, 2.8, 6, 6, 8.2, 10, wall)
    gable(s, side * 12, 11, 6, 7, 11, 2.4)
    arch(s, side * 12, 4.4, 11.1, 2.4, 4)
  }
  s.round(0, 10, 3, 6.6, 6.6, 5.6, stone)
  s.round(0, 15.6, 3, 7.2, 4, 2.1, wall)
  const marble = 0xfffbed
  s.round(0, 17.7, 3, 4.6, 2.1, 10.9, marble)
  s.oval(0, 28.4, 3, 2.85, 3.5, 2.1, marble)
  s.oval(0, 32.8, 3, 2.15, 3.1, 2.2, marble)
  s.oval(0, 32.7, 4.6, 1.43, 2.05, 1.2, 0xe0cdb2)
  for (const sign of [-1, 1]) {
    s.box(sign * 4.4, 26.1, 3, 7.6, 3.4, 3.1, marble, 0, -sign * 0.39)
    s.oval(sign * 8.4, 26.2, 3.5, 1.65, 0.9, 1, marble)
  }
}

// Sweep a section around the arena, in order from the infield outwards
// then down the street façade. Bend the stadium towards a rounded rectangle.
function stands(s: Site, rows: [number, number, number, number][], bend: number) {
  function point(index: number, [width, depth, height]: number[]): Point {
    const a = (index * tau) / 64
    const x = Math.sin(a),
      z = Math.cos(a)
    return [width * x * (1 + bend * z * z), height, depth * z * (1 + bend * x * x)]
  }
  for (let i = 0; i < 64; i++) {
    for (let j = 1; j < rows.length; j++) {
      const start = rows[j - 1],
        end = rows[j]
      const color = i % 4 === 0 && end[2] > start[2] ? stone : end[3]
      s.face(point(i, start), point(i, end), point(i + 1, end), color, point(i + 1, start))
    }
  }
}

function stadium(s: Site) {
  s.box(0, 0, 0, 178, 0.5, 226, 0xaca99f)
  s.box(0, 0.5, 0, 104, 0.35, 137, 0x478242)
  for (let i = -4; i <= 4; i++) s.box(0, 0.85, i * 12, 68, 0.08, 6, 0x629e4a)
  for (const side of [-1, 1]) {
    s.box(side * 34, 0.94, 0, 0.42, 0.08, 105, wall)
    s.box(0, 0.94, side * 52.5, 68, 0.08, 0.42, wall)
    for (const depth of [5.5, 16.5]) {
      const halfW = depth + 3.66
      for (const x of [-halfW, halfW]) s.box(x, 0.94, side * (52.5 - depth / 2), 0.4, 0.08, depth, wall)
      s.box(0, 0.94, side * (52.5 - depth), halfW * 2, 0.08, 0.4, wall)
    }
    s.box(0, 1, side * 53.5, 7.32, 2.44, 1.8, wall)
  }
  s.box(0, 0.94, 0, 68, 0.08, 0.42, wall)
  for (let i = 0; i < 28; i++) {
    const a = (i * tau) / 28
    s.box(9.15 * Math.sin(a), 0.94, 9.15 * Math.cos(a), 2.18, 0.08, 0.42, wall, a)
  }
  stands(
    s,
    [
      [49, 66, 0.8, dark],
      [49, 66, 2, dark],
      [54, 73, 6, 0x3266a1],
      [61, 82, 11, red],
      [65, 87, 11, wall],
      [65, 87, 14, dark],
      [70, 93, 17, 0x386eb4],
      [74, 98, 20, red],
      [79, 103, 24, gold],
      [81, 105, 24, wall],
      [81, 105, 17, 0xa2acac],
      [81, 105, 14, dark],
      [81, 105, 8, stone],
      [81, 105, 0, 0x5c676b],
    ],
    0.26,
  )
  for (const side of [-1, 1]) {
    s.box(side * 74, 28, 0, 22, 2, 107, 0xe9e8dc)
    for (let i = -5; i <= 5; i++) {
      s.box(side * 81, 0.5, i * 10, 2, 28, 2, stone)
      s.box(side * 74, 30, i * 10, 22, 0.75, 1.3, 0x9eacb3)
    }
    for (const sign of [-1, 1]) {
      const x = side * 65,
        z = sign * 77
      s.round(x, 0.5, z, 1.3, 0.8, 44, 0x8e9291, 8)
      const yaw = Math.atan2(x, z)
      s.box(x, 42, z, 17, 6, 1.8, dark, yaw)
      s.box(x * 0.99, 42.6, z * 0.99, 16, 4.8, 1, wall, yaw)
    }
  }
}

function plazaToros(s: Site) {
  const brick = 0xb45239
  s.round(0, 0, 0, 53.6, 53.6, 0.45, stone, 64)
  s.round(0, 0.45, 0, 27, 27, 0.5, 0xeabd72, 64)
  stands(
    s,
    [
      [26, 26, 0.9, red],
      [26, 26, 2.8, 0xb73024],
      [28, 28, 2.8, wall],
      [35, 35, 7.5, 0xad8c75],
      [37, 37, 7.5, red],
      [37, 37, 8.6, red],
      [44, 44, 14.5, 0xc8aca0],
      [48, 48, 14.5, stone],
      [48, 48, 16.5, brick],
      [50, 50, 16.5, tile],
      [50, 50, 0.45, brick],
    ],
    0,
  )
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48,
      x = Math.sin(a),
      z = Math.cos(a)
    s.box(x * 50, 0.5, z * 50, 4, 6.7, 0.5, 0x663832, a)
    s.box(x * 50, 9, z * 50, 3.5, 4.7, 0.5, 0x663832, a)
    s.oval(x * 50, 13.5, z * 50, 1.7, 1.6, 1.7, 0x663832)
    if (i % 4 === 0) {
      s.box(x * 49, 0.4, z * 49, 5, 20, 6, brick, a)
      s.box(x * 49, 19.4, z * 49, 6, 1.3, 7, stone, a)
      s.round(x * 49, 20.7, z * 49, 4.1, 0.5, 4, tile, 4)
    }
  }
}

const landmarks = { monserrate, colpatria, bacata, bolivar, stadium, guadalupe, plazaToros }

export function createLandmark(id: keyof typeof landmarks): THREE.Group {
  const site = new Site()
  landmarks[id](site)
  const group = site.build()
  group.name = id
  return group
}
