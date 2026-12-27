import * as THREE from 'three'
import { casterLayer } from './shadows.ts'
import type { Ground } from './geography.ts'
import { distanceTo, type Street, type Streets } from './streets.ts'

// Reuse the road strip's outer vertices so the beams, kerbs and barrier
// rails meet at the same angle and elevation as the rendered carriageway.
type Edge = { x: number; z: number; lift: number }
const concrete = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
export function bridgeBuilder(ground: Ground, streets: Streets, near: boolean) {
  const vertices: number[] = [],
    colors: number[] = []
  const color = new THREE.Color()
  function face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, tone: number) {
    color.setHex(tone)
    for (const p of [a, b, c, a, c, d]) {
      vertices.push(p.x, p.y, p.z)
      colors.push(color.r, color.g, color.b)
    }
  }
  function connect(
    s: Street,
    left: Edge,
    right: Edge,
    nextLeft: Edge,
    nextRight: Edge,
    t: number,
    prev: number,
  ) {
    const at = (p: Edge) => new THREE.Vector3(p.x, ground(p.x, p.z) + p.lift - 0.08, p.z)
    const a = at(left),
      b = at(right),
      c = at(nextRight),
      d = at(nextLeft)
    const down = (v: THREE.Vector3, h: number) => new THREE.Vector3(v.x, v.y - h, v.z)
    const up = (v: THREE.Vector3, h: number) => down(v, -h)
    const lift = (left.lift + nextLeft.lift) * 0.5
    if (lift < 0.09) return
    face(down(a, 0.84), down(b, 0.84), down(c, 0.84), down(d, 0.84), 0x77756e)
    for (const [p, q] of [
      [a, d],
      [b, c],
    ]) {
      const base = s.bridge ? 0.84 : lift + 1.1
      face(p, q, down(q, base), down(p, base), 0x97958b)
      face(up(p, 0.11), up(q, 0.11), q, p, 0xd5ccbb)
      if (lift > 0.28) {
        face(up(p, 0.5), up(q, 0.5), up(q, 0.11), up(p, 0.11), 0xaeaca2)
        face(up(p, 1.02), up(q, 1.02), up(q, 0.91), up(p, 0.91), 0x455263)
        if (near) {
          face(up(p, 0.76), up(q, 0.76), up(q, 0.71), up(p, 0.71), 0x5d6976)
          const edge = p.clone().lerp(q, Math.min(1, 0.13 / p.distanceTo(q)))
          face(up(p, 0.95), up(edge, 0.95), up(edge, 0.48), up(p, 0.48), 0x516071)
        }
      }
    }
    // A pier belongs on the median or verge, never in an active lower lane.
    if (!s.bridge || Math.floor((t + 14) / 31) === Math.floor((prev + 14) / 31)) return
    const mid = a.clone().lerp(b, 0.5)
    for (const other of streets.nearby(mid.x, mid.z, 13)) {
      if (!other.bridge && other !== s && distanceTo(other, mid.x, mid.z) < other.half + 1.9) return
    }
    const column = (y: number, w: number, d: number) => {
      const corner = (u: number, v: number) =>
        new THREE.Vector3(mid.x + s.dx * u + s.dz * v, mid.y + y, mid.z + s.dz * u - s.dx * v)
      return [corner(-d, -w), corner(d, -w), corner(d, w), corner(-d, w)]
    }
    function pier(y1: number, y2: number, w1: number, w2: number) {
      const lower = column(y1, w1, 0.72),
        upper = column(y2, w2, 0.72)
      for (let j = 0; j < 4; j++) face(lower[j], lower[(j + 1) % 4], upper[(j + 1) % 4], upper[j], 0xb9b5a9)
    }
    pier(-8, -2, 1.1, 1.1)
    pier(-2, -0.75, 1.1, s.half * 0.85)
  }
  function build() {
    if (!vertices.length) return
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    g.computeVertexNormals()
    const mesh = new THREE.Mesh(g, concrete)
    mesh.layers.enable(casterLayer)
    return mesh
  }
  return { connect, build }
}
