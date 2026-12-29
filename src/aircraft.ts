import * as THREE from 'three'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type Point = [number, number, number]

const gold = 0xffb50b
const honey = 0xe78a08
const navy = 0x10263b
const ivory = 0xfff3d4
const alloy = 0xa5b6bf
const rubber = 0x232737

// Bake all fixed parts and their paint into a single mesh.
class Airframe {
  private positions: number[] = []
  private colors: number[] = []

  private paint(color: number, count: number) {
    const { r, g, b } = new THREE.Color(color)
    for (let i = 0; i < count; i++) this.colors.push(r, g, b)
  }

  quad(a: Point, b: Point, c: Point, d: Point, color: number) {
    this.positions.push(...a, ...b, ...c, ...a, ...c, ...d)
    this.paint(color, 6)
  }

  private part(geometry: THREE.BufferGeometry, color: number) {
    const { position } = geometry.attributes
    const indices = geometry.index
    const count = indices?.count ?? position.count
    for (let i = 0; i < count; i++) {
      const j = indices ? indices.getX(i) : i
      this.positions.push(position.getX(j), position.getY(j), position.getZ(j))
    }
    this.paint(color, count)
    geometry.dispose()
  }

  oval(center: Point, radii: Point, color: number) {
    this.part(new THREE.SphereGeometry(1, 28, 16).scale(...radii).translate(...center), color)
  }

  rod(a: Point, b: Point, radius: number, color: number, endRadius = radius) {
    const start = new THREE.Vector3(...a)
    const delta = new THREE.Vector3(...b).sub(start)
    const center = start.addScaledVector(delta, 0.5)
    const geometry = new THREE.CylinderGeometry(endRadius, radius, delta.length(), radius > 0.1 ? 32 : 12)
    geometry.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()),
    )
    this.part(geometry.translate(center.x, center.y, center.z), color)
  }

  mesh() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    toCreasedNormals(geometry, Math.PI * 0.24)
    return new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        flatShading: false,
        roughness: 0.48,
        metalness: 0.08,
      }),
    )
  }
}

// Each station gives the longitudinal position, half-width and three heights.
// Keeping the beltline separate lets the livery follow the tapered tail.
type Station = [z: number, width: number, floor: number, belt: number, roof: number]
const fuselage: Station[] = [
  [-3.08, 0.46, -0.38, 0.03, 0.42],
  [-2.97, 0.54, -0.46, 0.08, 0.49],
  [-2.38, 0.6, -0.53, 0.14, 0.53],
  [-1.65, 0.68, -0.63, 0.15, 0.54],
  [-1.53, 0.69, -0.67, 0.16, 0.56],
  [-0.97, 0.75, -0.72, 0.17, 1.1],
  [0.12, 0.75, -0.67, 0.17, 1.1],
  [0.22, 0.75, -0.65, 0.17, 1.1],
  [0.48, 0.73, -0.62, 0.17, 1.06],
  [1.18, 0.6, -0.47, 0.14, 0.45],
  [1.3, 0.57, -0.45, 0.13, 0.4],
  [2.48, 0.35, -0.28, 0.09, 0.26],
  [3.68, 0.145, -0.14, 0.045, 0.15],
  [4.02, 0.095, -0.09, 0.04, 0.09],
  [4.12, 0, 0, 0, 0],
]

function cabin(body: Airframe, side: number, helicopter = false) {
  const section = ([z, width, floor, belt, roof]: Station) =>
    [
      [0, 1],
      [0.42, 0.98],
      [0.72, 0.91],
      [0.88, 0.77],
      [0.97, 0.5],
      [1, 0.1],
      [1, 0],
      [1, -0.06],
      [0.992, -0.23],
      [0.98, -0.31],
      [0.968, -0.36],
      [0.91, -0.58],
      [0.74, -0.8],
      [0.43, -0.955],
      [0, -1],
    ].map(([x, y]): Point => [width * x * side, belt + y * (y > 0 ? roof - belt : belt - floor), z])

  const sections = (helicopter ? helicopterHull : fuselage).map(section)
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i]
    const window = helicopter ? i <= 4 || i === 6 || i === 8 : [5, 6, 8, 9].includes(i)
    const pillar = helicopter && i > 3 ? 2 : 0
    for (let j = 0; j < a.length - 1; j++) {
      let color = gold
      if (window && j >= pillar && j < 5) {
        color = [0x2a526b, 0x1e4056, 0x16334e, 0x162f40, 0x11293e][j]
      } else if (j === 6 || j === 8) color = ivory
      else if (j === 7 || j === 9) color = navy
      else if (j > 11) color = honey
      body.quad(a[j], a[j + 1], b[j + 1], b[j], color)
    }
  }
  if (helicopter) {
    for (let i = 1; i <= 3; i++) {
      if (side > 0) body.rod(sections[i - 1][0], sections[i][0], 0.027, gold)
      body.rod(sections[i - 1][3], sections[i][3], 0.033, gold)
    }
    return
  }
  // Front pillars, rear glazing frames, door handles and engine air intakes.
  for (const i of [4, 5, 8, 9]) {
    const s = sections[i]
    for (let j = 0; j < 5; j++) body.rod(s[j], s[j + 1], 0.029, gold)
  }
  body.rod(sections[4][2], sections[5][2], 0.031, gold)
  body.rod(sections[8][2], sections[9][2], 0.033, gold)
  body.rod([side * 0.76, 0.21, -0.23], [side * 0.76, 0.21, -0.04], 0.022, alloy)
  body.oval([side * 0.29, 0.14, -3.082], [0.145, 0.095, 0.025], navy)
}

// A shared cambered airfoil for the wings, stabilizer and fin.
// Each row starts a painted band that runs to the next station.
type WingStation = [
  span: number,
  leading: number,
  trailing: number,
  height: number,
  thickness: number,
  paint: number,
]
const wing: WingStation[] = [
  [0, -1.82, 0.31, 1.1, 0.24, gold],
  [0.77, -1.82, 0.31, 1.1, 0.24, gold],
  [3.25, -1.78, 0.25, 1.22, 0.2, gold],
  [4.13, -1.73, 0.18, 1.27, 0.18, navy],
  [4.22, -1.72, 0.17, 1.275, 0.18, gold],
  [4.31, -1.71, 0.16, 1.28, 0.18, navy],
  [4.63, -1.67, 0.12, 1.3, 0.17, ivory],
  [4.85, -1.64, 0.1, 1.31, 0.16, gold],
  [5.42, -1.56, 0.03, 1.34, 0.14, navy],
  [5.58, -1.42, -0.09, 1.38, 0.11, navy],
  [5.66, -1.17, -0.32, 1.4, 0, navy],
]
const stabilizer: WingStation[] = [
  [0, 2.47, 4.03, 0, 0.12, gold],
  [1.36, 2.9, 3.98, 0.03, 0.09, navy],
  [1.54, 2.95, 3.97, 0.035, 0.08, ivory],
  [1.66, 2.99, 3.96, 0.04, 0.08, gold],
  [1.93, 3.09, 3.91, 0.05, 0.075, navy],
  [2.04, 3.25, 3.79, 0.05, 0, navy],
]
const fin: WingStation[] = [
  [0, 1.98, 4.09, 0, 0.24, gold],
  [0.34, 2.93, 4.14, 0, 0.19, gold],
  [0.85, 3.3, 4.19, 0, 0.15, 0xcf233d],
  [0.94, 3.34, 4.2, 0, 0.15, 0x0047a7],
  [1.03, 3.38, 4.21, 0, 0.14, 0xffd322],
  [1.21, 3.46, 4.23, 0, 0.14, ivory],
  [1.29, 3.51, 4.24, 0, 0.13, navy],
  [1.39, 3.62, 4.24, 0, 0.1, navy],
  [1.43, 3.74, 4.2, 0, 0, navy],
]

function airfoil(body: Airframe, stations: WingStation[], side: number) {
  const profile =
    side === 0
      ? [
          [0, 0],
          [0.1, 0.4],
          [0.32, 0.5],
          [0.71, 0.31],
          [0.73, 0.3],
          [1, 0.2],
          [1, -0.2],
          [0.73, -0.3],
          [0.71, -0.31],
          [0.32, -0.5],
          [0.1, -0.4],
          [0, 0],
        ]
      : [
          [0, 0],
          [0.035, 0.39],
          [0.12, 0.62],
          [0.32, 0.74],
          [0.71, 0.42],
          [0.73, 0.41],
          [1, 0.08],
          [1, -0.08],
          [0.32, -0.26],
          [0.09, -0.22],
          [0, 0],
        ]
  const sections = stations.map(([span, leading, trailing, height, thick]) =>
    profile.map(([u, v]): Point => {
      const z = leading + (trailing - leading) * u
      return side === 0 ? [v * thick, span, z] : [span * side, height + v * thick, z]
    }),
  )
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i]
    for (let j = 0; j < a.length - 1; j++) {
      const paint = stations[i - 1][5]
      const seam = side === 0 ? j === 3 || j === 7 : j === 4
      const color = seam && paint === gold ? 0xb86709 : paint
      body.quad(a[j], a[j + 1], b[j + 1], b[j], color)
    }
  }
}

function undercarriage(body: Airframe, side: number) {
  const hub = (offset: number): Point => [(1.25 + offset) * side, -1.08, -1.16]
  const axle = hub(0)
  const post: Point = [side * 0.55, -0.43, -0.64]
  for (const z of [-1.34, -0.06]) {
    body.rod(post, [side * 3.42, 1.23, z], 0.048, gold, 0.035)
  }
  body.rod([side * 0.45, -0.5, -1.4], axle, 0.075, navy, 0.045)
  body.rod([side * 0.43, -0.51, -0.15], axle, 0.045, alloy)
  body.rod(hub(-0.12), hub(0.12), 0.32, rubber)
  body.oval(axle, [0.16, 0.35, 0.35], rubber)
  body.rod(hub(-0.166), hub(0.166), 0.16, alloy)
  body.oval(hub(0.166), [0.027, 0.11, 0.11], gold)
}

export function createAircraft() {
  const model = new THREE.Group()
  const body = new Airframe()
  for (const side of [-1, 1]) {
    cabin(body, side)
    airfoil(body, wing, side)
    airfoil(body, stabilizer, side)
    undercarriage(body, side)
    // Fuel caps and the break between each flap and aileron.
    body.oval([side * 1.12, 1.29, -1.16], [0.072, 0.02, 0.072], alloy)
    body.rod([side * 3.25, 1.304, -0.3], [side * 3.25, 1.236, 0.25], 0.01, honey)
    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 10),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff3328 : 0x29ffab }),
    )
    tip.position.set(side * 5.62, 1.395, -0.75)
    tip.scale.set(0.075, 0.068, 0.15)
    model.add(tip)
  }
  airfoil(body, fin, 0)
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.064, 16, 10),
    new THREE.MeshBasicMaterial({ color: 0xff3217 }),
  )
  beacon.position.set(0, 1.43, 4.05)
  model.add(beacon)
  body.rod([0, 1.23, -0.12], [0, 1.58, 0.05], 0.031, navy, 0.012)
  body.rod([0, -0.1, 3.51], [0, -0.38, 3.88], 0.042, alloy)
  body.oval([0, -0.38, 3.88], [0.072, 0.145, 0.145], rubber)
  body.rod([-0.075, -0.38, 3.88], [0.075, -0.38, 3.88], 0.066, alloy)
  body.rod([0, 0, -3.09], [0, 0, -3.04], 0.48, honey)
  body.oval([0, 0, -3.22], [0.23, 0.23, 0.34], navy)

  const blades = new Airframe()
  for (const side of [-1, 1]) {
    blades.oval([0, side * 0.62, 0], [0.094, 0.66, 0.027], navy)
    blades.oval([0, side * 1.2, 0], [0.054, 0.093, 0.028], ivory)
  }
  const propeller = blades.mesh()
  propeller.position.z = -3.2
  propeller.material.transparent = true
  propeller.material.forceSinglePass = true
  model.add(body.mesh(), propeller)

  let previousTime = 0
  function animate(elapsedSeconds: number, speedMps: number) {
    propeller.rotation.z += (elapsedSeconds - previousTime) * (37 + speedMps * 0.75)
    propeller.material.opacity = THREE.MathUtils.clamp(1 - speedMps / 60, 0.25, 1)
    beacon.material.color.setHex(elapsedSeconds % 1.35 < 0.13 ? 0xffefcc : 0xff3217)
    previousTime = elapsedSeconds
  }
  return { model, animate }
}

// Wraparound windscreen, paired doors and a rising, tapered tail boom.
const helicopterHull: Station[] = [
  [-2.75, 0, -0.34, -0.34, -0.34],
  [-2.6, 0.54, -0.56, -0.31, 0.06],
  [-2.27, 0.81, -0.71, -0.24, 0.55],
  [-1.66, 0.97, -0.83, -0.14, 0.99],
  [-1.37, 1, -0.86, -0.1, 1.05],
  [-1.29, 1, -0.86, -0.09, 1.06],
  [-0.43, 1.02, -0.87, -0.06, 1.09],
  [-0.32, 1.02, -0.87, -0.05, 1.09],
  [0.62, 0.97, -0.81, 0.02, 1.05],
  [1.15, 0.83, -0.54, 0.13, 1],
  [1.87, 0.47, 0.04, 0.37, 0.82],
  [2.28, 0.34, 0.18, 0.48, 0.79],
  [5.95, 0.13, 0.56, 0.69, 0.84],
  [6.45, 0.09, 0.62, 0.72, 0.82],
  [6.56, 0, 0.72, 0.72, 0.72],
]

function rotor(count: number, radius: number) {
  const blades = new Airframe()
  const width = count === 3 ? 0.033 : 0.077
  for (let i = 0; i < count; i++) {
    const a = (i * Math.PI * 2) / count
    const point = (r: number, offset: number): Point => [
      radius * (r * Math.cos(a) - offset * Math.sin(a)),
      0,
      radius * (r * Math.sin(a) + offset * Math.cos(a)),
    ]
    const band = (start: number, end: number, color: number) =>
      blades.quad(point(start, -width), point(start, width), point(end, width), point(end, -width), color)
    band(0, 0.1, alloy)
    band(0.1, 0.84, navy)
    band(0.84, 0.89, ivory)
    band(0.89, 1, gold)
  }
  const mesh = blades.mesh()
  mesh.material.transparent = true
  mesh.material.opacity = 0.82
  mesh.material.depthWrite = false
  mesh.material.forceSinglePass = true
  return mesh
}

export function createHelicopter() {
  const model = new THREE.Group()
  const body = new Airframe()
  for (const side of [-1, 1]) {
    cabin(body, side, true)
    // Door handles, skid supports and curved tips.
    for (const z of [-0.63, 0.3]) body.rod([side, -0.03, z], [side, -0.03, z + 0.17], 0.025, alloy)
    for (const z of [-1.25, 0.65]) {
      body.rod([side * 0.52, -0.52, z], [side * 1.12, -1.34, z], 0.064, navy)
    }
    body.rod([side * 1.12, -1.34, 1.49], [side * 1.12, -1.34, -1.95], 0.075, navy)
    body.rod([side * 1.12, -1.34, -1.95], [side * 1.12, -1.14, -2.28], 0.075, navy, 0.05)
    body.rod([side * 0.36, 1.11, 0.62], [side * 0.44, 1.17, 1.46], 0.18, navy, 0.136)
    body.oval([side * 0.44, 1.17, 1.46], [0.11, 0.11, 0.02], rubber)
    airfoil(
      body,
      [
        [0, 4.1, 4.92, 0.63, 0.11, gold],
        [1.16, 4.36, 4.92, 0.68, 0.085, ivory],
        [1.27, 4.39, 4.92, 0.69, 0.08, navy],
        [1.46, 4.52, 4.9, 0.74, 0, navy],
      ],
      side,
    )
  }
  airfoil(
    body,
    [
      [-0.22, 6.25, 6.55, 0, 0, navy],
      [0.06, 6.01, 6.54, 0, 0.1, gold],
      [0.7, 5.45, 6.47, 0, 0.2, gold],
      [1.33, 5.97, 6.56, 0, 0.14, 0xcf233d],
      [1.44, 6.02, 6.58, 0, 0.13, 0x0047a7],
      [1.55, 6.07, 6.6, 0, 0.12, 0xffd322],
      [1.77, 6.17, 6.64, 0, 0.1, navy],
      [1.9, 6.28, 6.61, 0, 0, navy],
    ],
    0,
  )
  body.oval([0, 1, 0.24], [0.68, 0.52, 1.21], gold)
  body.rod([0, 1.36, -0.12], [0, 1.73, -0.12], 0.33, navy, 0.15)
  body.rod([0, 1.7, -0.12], [0, 1.99, -0.12], 0.09, alloy)
  body.oval([0, 1.97, -0.12], [0.29, 0.115, 0.29], gold)
  body.rod([0, 0.81, 6.2], [0.36, 0.81, 6.2], 0.105, navy)
  const main = rotor(3, 5.28)
  main.position.set(0, 1.94, -0.12)
  const tail = rotor(2, 0.87)
  tail.position.set(0.32, 0.81, 6.2)
  tail.rotation.z = Math.PI / 2
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.065), new THREE.MeshBasicMaterial())
  beacon.position.set(0, 1.92, 6.43)
  model.add(body.mesh(), main, tail, beacon)
  function animate(time: number) {
    main.rotation.y = time * 44
    tail.rotation.x = time * 185
    beacon.material.color.setHex(time % 1.35 < 0.13 ? 0xffefcc : 0xff3217)
  }
  return { model, animate }
}
