import * as THREE from 'three'

export type Point = [number, number, number]
export const tau = Math.PI * 2
const cube = new THREE.BoxGeometry()
const crown = new THREE.DodecahedronGeometry(1)
const leaves = new THREE.IcosahedronGeometry(1, 1)
const leaf = leaves.attributes.position
for (let i = 0; i < leaf.count; i++) {
  const x = leaf.getX(i),
    y = leaf.getY(i),
    z = leaf.getZ(i)
  const r = 1 + 0.14 * Math.sin(9 * x + 6 * y) * Math.cos(7 * z - 3 * x)
  leaf.setXYZ(i, x * r, y * r, z * r)
}
export const wall = 0xfff7de,
  tile = 0xc4633f,
  stone = 0xd9c7a6,
  dark = 0x364555
export const gold = 0xeab755,
  red = 0xd74533

// Bake each site into one flat-shaded mesh. Architectural dimensions use
// metres, with y measured from the foot of each solid and +Z facing the plaza.
export class Site {
  readonly sprays: number[] = []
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

  cluster(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number) {
    this.transform.makeScale(rx, ry, rz).setPosition(x, y, z)
    this.add(leaves, color)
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
    if (this.sprays.length) group.userData.sprays = this.sprays
    group.add(new THREE.Mesh(mesh, new THREE.MeshLambertMaterial({ vertexColors: true })))
    return group
  }
}

export function trees(s: Site, x: number, y: number, z: number, h: number) {
  s.box(x, y, z, h * 0.1, h * 0.6, h * 0.1, 0x76604a)
  s.cluster(x, y + h * 0.65, z, h * 0.31, h * 0.43, h * 0.29, 0x47734b)
  s.cluster(x + h * 0.09, y + h * 0.78, z, h * 0.22, h * 0.34, h * 0.24, 0x7c994e)
}

export function spire(s: Site, x: number, y: number, z: number, height: number) {
  for (let i = 0; i < 8; i++) {
    const radius = (10 - i) * height * 0.0024
    s.round(x, y + (i * height) / 8, z, radius, radius * 0.9, height / 8, i % 2 ? red : wall, 6)
  }
  s.oval(x, y + height, z, 0.6, 0.6, 0.6, red)
}

export function cross(s: Site, x: number, y: number, z: number, h: number) {
  s.box(x, y, z, h / 8, h, h / 8, gold)
  s.box(x, y + 0.62 * h, z, h * 0.63, h / 8, h / 8, gold)
}

export function gable(s: Site, x: number, y: number, z: number, w: number, d: number, rise: number) {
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

// One continuous arched opening with a flat face. Overlapping an ellipsoid
// and a box made triangular patches show through the window at an angle.
export function arch(
  s: Site,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  color = dark,
  yaw = 0,
  depth = 0.38,
) {
  const r = w * 0.5
  const center = y + h - r
  const c = Math.cos(yaw),
    sn = Math.sin(yaw)
  const point = (u: number, v: number, d: number): Point => [x + c * u + sn * d, v, z - sn * u + c * d]
  const a = depth * 0.5
  s.box(x, y, z, w, h - r, depth, color, yaw)
  for (let i = 0; i < 16; i++) {
    const t = (i * Math.PI) / 16,
      next = t + Math.PI / 16
    const p = (d: number) => point(r * Math.cos(t), center + r * Math.sin(t), d)
    const q = (d: number) => point(r * Math.cos(next), center + r * Math.sin(next), d)
    s.face(point(0, center, a), p(a), q(a), color)
    s.face(point(0, center, -a), q(-a), p(-a), color)
    s.face(p(a), p(-a), q(-a), color, q(a))
  }
}
