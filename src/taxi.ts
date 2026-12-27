import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { landscapeNoise } from './sky.ts'

type Point = [number, number, number]
type Surface = (u: number, v: number) => Point
const yellow = 0xffd31d,
  trim = 0x181e25,
  rubber = 0x22252a,
  chrome = 0xcbd7df
const wheelbase = 2.5,
  radius = 0.31
const lerp = THREE.MathUtils.lerp

// Combine the shell, trim and fittings into a single vertex-coloured draw.
// Moving wheels and lights can then be animated independently of the body.
class Parts {
  private positions: number[] = []
  private normals: number[] = []
  private colors: number[] = []
  private indices: number[] = []

  add(g: THREE.BufferGeometry, color: number) {
    const n = this.positions.length / 3
    const { position, normal } = g.attributes
    const { r, g: green, b } = new THREE.Color(color)
    for (let i = 0; i < position.count; i++) {
      this.positions.push(position.getX(i), position.getY(i), position.getZ(i))
      this.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i))
      this.colors.push(r, green, b)
    }
    for (let i = 0; i < (g.index?.count ?? position.count); i++)
      this.indices.push(n + (g.index?.getX(i) ?? i))
    g.dispose()
  }
  box(center: Point, size: Point, color: number, rounding = 0, yaw = 0) {
    const shape = rounding ? new RoundedBoxGeometry(...size, 1, rounding) : new THREE.BoxGeometry(...size)
    this.add(shape.rotateY(yaw).translate(...center), color)
  }
  line(points: Point[], radius: number, color: number) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
    this.add(new THREE.TubeGeometry(curve, points.length * 2, radius, 6), color)
  }
  surface(at: Surface, color: number, cols = 8, rows = 6) {
    const panel = new THREE.PlaneGeometry(1, 1, cols, rows)
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) {
        panel.attributes.position.setXYZ(i * (cols + 1) + j, ...at(j / cols, i / rows))
      }
    panel.computeVertexNormals()
    this.add(panel, color)
  }
  mesh(material: THREE.Material) {
    const geo = new THREE.BufferGeometry()
    geo.setIndex(this.indices)
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    material.vertexColors = true
    material.side = THREE.DoubleSide
    return new THREE.Mesh(geo, material)
  }
}

const axle = wheelbase / 2
function fender(z: number) {
  const dist = Math.abs(Math.abs(z) - axle)
  return dist <= 0.357 ? radius + Math.sqrt(0.357 ** 2 - dist ** 2) : 0.183
}
function width(z: number) {
  const end = Math.max(0, Math.abs(z) - 1.72)
  return (
    0.871 +
    0.011 * Math.exp(-((Math.abs(z) - axle) ** 2) * 14) -
    0.25 * (1 - Math.sqrt(Math.max(0, 1 - (end / 0.28) ** 2)))
  )
}
function belt(z: number) {
  return 0.98 + z * 0.035 - 0.129 * Math.max(0, -z - 0.97) ** 2
}

function coachwork(body: Parts, glass: Parts) {
  const stations = [
    -2, -1.991, -1.962, -1.915, -1.86, -1.798, -1.72, 1.72, 1.798, 1.86, 1.915, 1.962, 1.991, 2,
  ]
  for (let n = -8; n <= 8; n++) stations.push(n * 0.1)
  for (const z of [-axle, axle]) {
    stations.push(z - 0.361, z + 0.361)
    for (let n = 0; n <= 20; n++) stations.push(z - 0.357 * Math.cos((n * Math.PI) / 20))
  }
  stations.sort((a, b) => a - b)
  const side = (z: number, i: number): Point => {
    const w = width(z),
      top = belt(z),
      floor = fender(z)
    const bottom = top - 0.16
    const edge = floor > 0.2 ? 0.005 : 0.07
    return [
      [w - edge, floor, z],
      [w - edge * 0.25, lerp(floor, bottom, 0.12), z],
      [w, lerp(floor, bottom, 0.38), z],
      [w, bottom, z],
      [w - 0.012, top - 0.096, z],
      [w - 0.032, top - 0.061, z],
      [w - 0.091, top - 0.025, z],
      [w - 0.167, top - 0.011, z],
      [0, top, z],
    ][i] as Point
  }
  for (const sign of [-1, 1]) {
    body.surface(
      (u, v) => {
        const [x, y, z] = side(stations[Math.round(u * (stations.length - 1))], Math.round(v * 8))
        return [sign * x, y, z]
      },
      yellow,
      stations.length - 1,
      8,
    )
    body.surface(
      (u, v) => {
        const [x, y, z] = side(sign * 2, Math.round(v * 8))
        return [x * (u * 2 - 1), y, z]
      },
      yellow,
      1,
      8,
    )
    for (const z of [-axle, axle]) {
      // Dark wheel wells and the rolled metal lip around each cutout.
      const arch: Point[] = []
      for (let i = 0; i <= 20; i++) {
        const a = (i * Math.PI) / 20,
          p = z - 0.357 * Math.cos(a)
        arch.push([sign * width(p), radius + 0.357 * Math.sin(a), p])
      }
      body.line(arch, 0.012, 0xf3ac10)
      body.surface(
        (u, v) => {
          const [x, y, p] = arch[Math.round(u * 20)]
          return [lerp(x * 0.994, sign * 0.595, v), y - 0.003, p]
        },
        trim,
        20,
        1,
      )
      body.add(
        new THREE.CircleGeometry(0.357, 32, 0, Math.PI).rotateY(Math.PI / 2).translate(sign * 0.6, radius, z),
        trim,
      )
    }
    body.box([sign * 0.831, 0.204, 0], [0.045, 0.066, 1.746], trim, 0.018)
    for (const z of [-0.86, 0.19, 1.03]) {
      const end = z > 1 ? 0.895 : z
      const seam = [5, 4, 3].map((i) => {
        const [x, y] = side(z, i)
        return [sign * (x + 0.002), y, z] as Point
      })
      body.line(
        [
          ...seam,
          [sign * (width(z) + 0.003), 0.693, z],
          [sign * (width(end) + 0.003), 0.461, end],
          [sign * 0.865, 0.269, end],
        ],
        0.0045,
        0x966316,
      )
    }
    for (const z of [0.045, 0.942]) {
      body.box([sign * 0.872, 0.767, z], [0.021, 0.052, 0.171], trim, 0.009)
      body.box([sign * 0.888, 0.777, z], [0.024, 0.028, 0.148], chrome, 0.011)
    }
    body.line(
      [
        [sign * 0.809, 0.944, -0.743],
        [sign * 0.919, 1.021, -0.809],
        [sign * 0.989, 1.024, -0.849],
      ],
      0.028,
      trim,
    )
    body.box([sign * 0.982, 1.055, -0.838], [0.217, 0.133, 0.158], trim, 0.057)
    body.box([sign * 0.982, 1.072, -0.854], [0.226, 0.108, 0.167], yellow, 0.05)
    body.box([sign * 0.982, 1.057, -0.754], [0.176, 0.088, 0.013], 0x7e9cad, 0.006)
  }
  body.box([0, 0.263, 0], [1.38, 0.19, 3.74], trim, 0.08)

  // Side windows, windscreens and roof share the exact same curved edges.
  const windowEdge = (u: number, t: number): Point => {
    const z = lerp(lerp(-1.075, 1.842, u), lerp(-0.346, 1.26, u), t)
    const arch = 4 * u * (1 - u)
    return [
      0.799 - 0.153 * t + 0.029 * Math.sin(t * Math.PI),
      lerp(belt(z) - 0.055, 1.421 + arch * 0.064, t),
      z,
    ]
  }
  function pane(point: Surface, left: number, right: number, split = false) {
    const us = split
      ? [0, left, left + 0.012, 0.432, 0.48, right - 0.012, right, 1]
      : [0, left, left + 0.012, right - 0.012, right, 1]
    const vs = [0, 0.033, 0.059, 0.917, 0.95, 1]
    for (let i = 1; i < us.length; i++)
      for (let j = 1; j < vs.length; j++) {
        const paint = i === 1 || j === 1 || i === us.length - 1 || j === vs.length - 1
        const isGlass = (i === 3 || (split && i === 5)) && j === 3
        const sample: Surface = (u, v) => point(lerp(us[i - 1], us[i], u), lerp(vs[j - 1], vs[j], v))
        const parts = isGlass ? glass : body
        parts.surface(sample, isGlass ? 0x284f64 : paint ? yellow : trim, isGlass ? 14 : 4, j === 3 ? 9 : 2)
      }
  }
  for (const sign of [-1, 1]) {
    pane(
      (u, t) => {
        const [x, y, z] = windowEdge(u, t)
        return [sign * x, y, z]
      },
      0.034,
      0.907,
      true,
    )
    const windscreen: Surface = (u, t) => {
      const [x, y, z] = windowEdge(sign < 0 ? 0 : 1, t)
      const q = 2 * u - 1
      return [
        q * x,
        y + (0.064 + 0.018 * Math.sin(t * Math.PI)) * (1 - q * q),
        z + sign * 0.092 * (1 - q * q),
      ]
    }
    pane(windscreen, 0.038, 0.962)
    const wiper = (u: number, t: number): Point => {
      const [x, y, z] = windscreen(u, t)
      return [x, y + 0.008, z + 0.017 * sign]
    }
    body.line([wiper(0.287, 0.124), wiper(0.458, 0.135), wiper(0.697, 0.137)], 0.01, trim)
    body.line([wiper(0.47, 0.061), wiper(0.538, 0.122)], 0.015, trim)
  }
  body.surface(
    (u, v) => {
      const [x, y, z] = windowEdge(v, 1)
      const q = 2 * u - 1
      return [q * x, y + 0.064 * (1 - q * q), z + (2 * v - 1) * 0.092 * (1 - q * q)]
    },
    yellow,
    18,
    10,
  )
}

function wheel() {
  const parts = new Parts()
  const cylinder = (r: number, w: number, x: number, color: number) => {
    parts.add(new THREE.CylinderGeometry(r, r, w, 32).rotateZ(Math.PI / 2).translate(x, 0, 0), color)
  }
  cylinder(0.285, 0.204, 0, rubber)
  for (const side of [-1, 1]) {
    parts.add(
      new THREE.TorusGeometry(0.245, 0.065, 9, 32).rotateY(Math.PI / 2).translate(side * 0.051, 0, 0),
      rubber,
    )
  }
  cylinder(0.183, 0.026, 0.107, 0x424954)
  parts.add(new THREE.TorusGeometry(0.168, 0.012, 6, 28).rotateY(Math.PI / 2).translate(0.122, 0, 0), chrome)
  cylinder(0.062, 0.035, 0.132, chrome)
  cylinder(0.033, 0.008, 0.152, trim)
  for (let i = 0; i < 7; i++) {
    parts.add(
      new THREE.BoxGeometry(0.026, 0.121, 0.039).translate(0.121, 0.105, 0).rotateX((i * Math.PI * 2) / 7),
      chrome,
    )
  }
  return parts.mesh(new THREE.MeshStandardMaterial({ roughness: 0.63 }))
}

function fittings(body: Parts, brakes: Parts, headlights: Parts) {
  body.box([0, 0.295, 1.979], [1.49, 0.175, 0.115], trim, 0.054)
  body.box([0, 0.647, 1.989], [0.597, 0.296, 0.077], 0xd58a04, 0.038)
  body.box([0, 0.648, 2.024], [0.498, 0.236, 0.036], trim, 0.016)
  body.box([0, 0.824, 2.008], [0.553, 0.032, 0.039], chrome, 0.015)
  body.box([0, 0.922, 2.006], [0.113, 0.056, 0.017], chrome, 0.008)
  body.box([0, 0.922, 2.016], [0.093, 0.037, 0.01], trim, 0.005)
  body.box([0, 1.444, 1.392], [1.257, 0.067, 0.165], yellow, 0.033)
  brakes.box([0, 1.442, 1.477], [0.429, 0.026, 0.009], 0xff4846, 0.004)
  body.box([0, 0.346, -1.996], [1.27, 0.273, 0.07], trim, 0.033)
  body.box([0, 0.637, -1.991], [0.791, 0.158, 0.059], trim, 0.029)
  for (const y of [0.584, 0.645, 0.703]) body.box([0, y, -2.024], [0.746, 0.012, 0.009], chrome)
  for (let i = -5; i <= 5; i++) body.box([i * 0.109, 0.342, -2.033], [0.012, 0.237, 0.018], 0x38404a)
  body.box([0, 0.454, -2.044], [0.498, 0.236, 0.036], trim, 0.016)
  body.line(
    [
      [-0.403, 1.511, 0.927],
      [-0.403, 1.568, 0.974],
      [-0.403, 1.722, 1.142],
    ],
    0.009,
    trim,
  )
  body.box([-0.403, 1.493, 0.927], [0.065, 0.057, 0.114], trim, 0.028)
  body.box([0, 1.568, 0.259], [0.654, 0.057, 0.328], trim, 0.027)
  body.box([0, 1.679, 0.259], [0.617, 0.201, 0.258], yellow, 0.058)
  for (const s of [-1, 1]) {
    // Wrap contrasting lamp housings around both rear quarters.
    body.box([s * 0.604, 0.814, 1.982], [0.406, 0.205, 0.128], 0x580e1b, 0.055, s * 0.403)
    brakes.box([s * 0.616, 0.854, 2.037], [0.362, 0.082, 0.049], 0xff2429, 0.024, s * 0.403)
    brakes.box([s * 0.721, 0.801, 1.996], [0.148, 0.119, 0.038], 0xef181f, 0.018, s * 0.403)
    body.box([s * 0.546, 0.772, 2.077], [0.154, 0.05, 0.018], 0xf5e8d8, 0.008, s * 0.403)
    body.box([s * 0.782, 0.814, 1.897], [0.124, 0.18, 0.205], 0x580e1b, 0.054, -s * 0.558)
    brakes.box([s * 0.786, 0.853, 1.951], [0.078, 0.078, 0.124], 0xff2326, 0.032, -s * 0.61)
    body.line(
      [
        [s * 0.471, 0.943, 2.002],
        [s * 0.472, 0.838, 2.003],
        [s * 0.472, 0.657, 2.004],
        [s * 0.503, 0.491, 2.004],
        [s * 0.427, 0.453, 2.004],
        [0, 0.453, 2.004],
      ],
      0.0044,
      0x985d0a,
    )
    body.box([s * 0.532, 0.313, 2.038], [0.201, 0.041, 0.02], 0xc20f27, 0.009)
    body.box([s * 0.584, 0.672, -1.963], [0.391, 0.159, 0.173], trim, 0.066, -s * 0.411)
    headlights.box([s * 0.59, 0.675, -2.024], [0.325, 0.116, 0.088], 0xfffae3, 0.043, -s * 0.411)
    body.box([s * 0.769, 0.676, -1.924], [0.069, 0.093, 0.091], 0xffa218, 0.033, -s * 0.492)
    headlights.box([s * 0.547, 0.332, -2.036], [0.116, 0.057, 0.02], 0xffeabe, 0.01)
  }
}

// Canvas lettering stays sharp close up and naturally mipmaps in chase view.
function lettering(model: THREE.Group) {
  function label(w: number, h: number, word: string, caption = '', fill = '#fffdf0') {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 192
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.roundRect(0, 0, 512, 192, caption ? 4 : 24)
    ctx.fill()
    ctx.fillStyle = '#13202a'
    ctx.textAlign = 'center'
    ctx.font = '900 155px Arial, sans-serif'
    ctx.fillText(word, 256, caption ? 130 : 151, 463)
    if (caption) {
      ctx.font = 'bold 44px Arial, sans-serif'
      ctx.fillText(caption, 256, 176, 470)
      ctx.lineWidth = 5
      ctx.strokeStyle = ctx.fillStyle
      ctx.strokeRect(5, 5, 502, 182)
    }
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    const geo = new THREE.PlaneGeometry(w, h)
    const material = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5 })
    return (x: number, y: number, z: number, yaw: number) => {
      const mesh = new THREE.Mesh(geo, material)
      mesh.position.set(x, y, z)
      mesh.rotation.y = yaw
      model.add(mesh)
    }
  }
  const plate = label(0.466, 0.205, 'TFS·826', 'BOGOTÁ D.C.')
  const taxi = label(0.505, 0.148, 'TAXI', '', '#ffda37')
  const id = label(0.581, 0.248, 'TFS·826', 'SERVICIO PÚBLICO')
  plate(0, 0.647, 2.044, 0)
  plate(0, 0.454, -2.064, Math.PI)
  for (const s of [-1, 1]) {
    taxi(0, 1.68, 0.259 + s * 0.131, s === 1 ? 0 : Math.PI)
    id(0.875 * s, 0.508, 0.534, (s * Math.PI) / 2)
  }
}

function contactShadow() {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 coords;
      void main(){
        coords=position.xy;
        gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying vec2 coords;
      void main(){
      #include <logdepthbuf_fragment>

        vec2 p=abs(coords);
        float d=length(max(p-vec2(.55,1.54),0.));
        float shadow=1.-smoothstep(.16,.86,d);
        float tires=1.-smoothstep(.08,.41,length(p-vec2(.755,1.25)));
        gl_FragColor=vec4(.018,.023,.039,.69*shadow+.25*tires);
      }`,
  })
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.88, 4.84), mat)
  plane.rotation.x = -Math.PI / 2
  plane.position.y = 0.026
  return plane
}

// Local halos give the lamps a soft falloff without adding scene lights.
function glow(cabin: THREE.Group, z: number, color: number) {
  const intensity = { value: 0 }
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { intensity, direction: { value: Math.sign(z) }, color: { value: new THREE.Color(color) } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 coords;
      uniform float direction;
      varying float visible;
      void main(){
        coords=position.xy;
        vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
        visible=smoothstep(.0,.54,dot(normalize(-center.xyz),modelViewMatrix[2].xyz)*direction);
        center.xy+=coords*vec2(1.35,1.);
        gl_Position=projectionMatrix*center;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying vec2 coords;
      uniform float intensity;
      varying float visible;
      uniform vec3 color;
      void main(){
      #include <logdepthbuf_fragment>

        float fade=max(0.,1.-length(coords)*2.);
        gl_FragColor=vec4(color,visible*intensity*pow(fade,3.2));
      }`,
  })
  const plane = new THREE.PlaneGeometry(1, 1)
  for (const s of [-1, 1]) {
    const lamp = new THREE.Mesh(plane, material)
    lamp.position.set(s * 0.612, z > 0 ? 0.839 : 0.674, z)
    cabin.add(lamp)
  }
  return intensity
}

export function createTaxi() {
  const model = new THREE.Group()
  const cabin = new THREE.Group()
  const body = new Parts(),
    glass = new Parts(),
    brakes = new Parts(),
    headlights = new Parts()
  coachwork(body, glass)
  fittings(body, brakes, headlights)
  lettering(cabin)
  const paint = new THREE.MeshStandardMaterial({ roughness: 0.345, metalness: 0.082 })
  const windows = new THREE.MeshStandardMaterial({ roughness: 0.21, metalness: 0.22 })
  const light = new THREE.MeshStandardMaterial({ emissive: 0xffedcc })
  const rear = new THREE.MeshStandardMaterial({ emissive: 0xff171c })
  const sky = { value: 1 }
  // A reflected horizon and shifting cloud highlights follow the viewer.
  windows.onBeforeCompile = (shader) => {
    shader.uniforms.clouds = { value: landscapeNoise() }
    shader.uniforms.daylight = sky
    shader.fragmentShader =
      'uniform sampler2D clouds; uniform float daylight;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float cloud = texture2D(clouds,r.xz/(.26+abs(r.y))*.55).r;
      float bright = smoothstep(-.12,.64,r.y+cloud*.2);
      float edge=1.-max(0.,dot(normal,normalize(vViewPosition)));
      outgoingLight += vec3(.49,.77,.98)*(.09+daylight*.91)*bright*(.046+.135*cloud+.23*edge*edge);
      #include <opaque_fragment>`,
      )
  }
  cabin.add(body.mesh(paint), glass.mesh(windows), headlights.mesh(light), brakes.mesh(rear))
  model.add(cabin, contactShadow())
  const tailGlow = glow(cabin, 2.101, 0xff2e16)
  const headGlow = glow(cabin, -2.099, 0xffecd0)
  const wheels: THREE.Mesh[] = []
  const tire = wheel()
  for (const z of [-axle, axle])
    for (const s of [-1, 1]) {
      const w = tire.clone()
      w.position.set(s * 0.762, radius, z)
      w.scale.x = s
      w.rotation.order = 'YXZ'
      wheels.push(w)
      model.add(w)
    }
  function animate(dt: number, speed: number, steer: number, braking: boolean, night: number) {
    for (const w of wheels) {
      w.rotation.x -= (speed * dt) / radius
      if (w.position.z < 0) w.rotation.y = -steer * 0.46
    }
    const roll = steer * Math.min(1, Math.abs(speed) / 13) * 0.028
    cabin.rotation.z = THREE.MathUtils.damp(cabin.rotation.z, roll, 8, dt)
    cabin.rotation.x = THREE.MathUtils.damp(cabin.rotation.x, braking ? -0.016 * Math.sign(speed) : 0, 10, dt)
    light.emissiveIntensity = 0.28 + night * 1.6
    rear.emissiveIntensity = braking ? 3.5 : 0.18 + night * 0.42
    tailGlow.value = (braking ? 0.27 : 0.0) + night * (braking ? 0.45 : 0.34)
    headGlow.value = night * 0.8
    sky.value = 1 - night
  }
  animate(0, 0, 0, false, 0)
  return { model, animate }
}
