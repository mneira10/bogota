import * as THREE from 'three'
import type { Ground } from './geography.ts'
import type { Flight } from './flight.ts'
import { halfWidth, runwayHeight, runways, type Runway } from './runway.ts'

// One tile shared across both strips. Slab joints, aggregate and darker wheel
// paths give the surface detail right down to a pilot's-eye view.
function pavement() {
  const size = 512
  const pixels = new Uint8Array(size * size * 4)
  let seed = 184
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const x = Math.abs(col - size / 2) / 8
      const i = 4 * (row * size + col)
      const joint = col % 48 === 0 || row % 64 === 0 ? 9 : 0
      const track = Math.exp(-((x - 3.8) ** 2) / 3.2)
      const edgeLine = Math.abs(x - halfWidth + 0.65) < 0.35
      const base = edgeLine ? 232 : x > halfWidth ? 73 : 103
      const light = base - joint + ((seed >>> 24) / 255 - 0.5) * 21 - track * (15 + 4 * Math.sin(12 * x))
      pixels[i] = light
      pixels[i + 1] = light + 1
      pixels[i + 2] = light + 3
      pixels[i + 3] = 255
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

type Batch = { xyz: number[]; uv: number[]; indices: number[] }
function batch(): Batch {
  return { xyz: [], uv: [], indices: [] }
}

// Sample short sections of pavement against the same heightfield as the
// landing gear. Lower the outer shoulders into the existing grass.
function rectangle(
  batch: Batch,
  r: Runway,
  ground: Ground,
  distance: number,
  center: number,
  length: number,
  width: number,
  paint = false,
) {
  const rows = Math.ceil(length / 6),
    cols = Math.ceil(width / 5)
  for (let i = 0; i <= rows; i++) {
    const along = distance + (i * length) / rows
    for (let j = 0; j <= cols; j++) {
      const across = center - width / 2 + (j * width) / cols
      const { x, z } = r.point(along, across)
      const shoulder = Math.max(0, Math.abs(across) - halfWidth) * 0.15
      const y = runwayHeight(ground, x, z) + (paint ? 0.025 : 0) - shoulder
      const index = batch.xyz.length / 3
      batch.xyz.push(x, y, z)
      batch.uv.push(0.5 + across / 64, along / 64)
      if (i < rows && j < cols) {
        const next = index + cols + 1
        batch.indices.push(index, index + 1, next, next, index + 1, next + 1)
      }
    }
  }
}

function mesh(batch: Batch, material: THREE.Material) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(batch.xyz, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uv, 2))
  geometry.setIndex(batch.indices)
  geometry.computeVertexNormals()
  return new THREE.Mesh(geometry, material)
}

// Stencil designators, laid out from the approaching pilot's perspective.
const glyph: Record<string, string[]> = {
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  R: ['1110', '1001', '1110', '1010', '1001'],
  L: ['100', '100', '100', '100', '111'],
}
function paintStrip(batch: Batch, r: Runway, ground: Ground) {
  for (let d = 124; d < r.length - 160; d += 60) rectangle(batch, r, ground, d, 0, 30, 1.3, true)
  for (const direction of [-1, 1]) {
    const bar = (d: number, x: number, length: number, width: number) => {
      rectangle(
        batch,
        r,
        ground,
        direction > 0 ? d : r.length - d - length,
        direction * x,
        length,
        width,
        true,
      )
    }
    const label = direction > 0 ? r.name : r.reverseName
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) bar(7, side * (3.2 + i * 3.28), 29, 1.9)
      for (let i = 0; i < 3; i++) bar(163, side * (10 + i * 3.5), 25, 1.9)
      bar(294, side * 12.5, 43, 6.2)
      for (let i = 0; i < 2; i++) bar(466, side * (11 + i * 3.5), 25, 1.9)
      bar(600, side * 11, 25, 2.4)
    }
    for (let i = 0; i < label.length; i++) {
      const character = glyph[label[i]]
      const center = i === 2 ? 0 : i === 1 ? 4.7 : -4.7
      for (const [row, line] of character.entries()) {
        for (let col = 0; col < line.length; col++) {
          if (line[col] === '1')
            bar((i === 2 ? 47 : 78) + (4 - row) * 4.9, center + (col - (line.length - 1) / 2) * 2.3, 4.9, 2.3)
        }
      }
    }
  }
}

function runwayLights(ground: Ground) {
  const xyz: number[] = [],
    colors: number[] = []
  const warm = new THREE.Color('#fff3d9'),
    amber = new THREE.Color('#ffb021')
  const green = new THREE.Color('#67ffb1'),
    blue = new THREE.Color('#5ea1ff')
  for (const r of runways) {
    const lamp = (along: number, across: number, color: THREE.Color) => {
      const { x, z } = r.point(along, across)
      xyz.push(x, runwayHeight(ground, x, z) + 0.34, z)
      colors.push(color.r, color.g, color.b)
    }
    for (let d = 15; d < r.length; d += 30) {
      for (const side of [-1, 1]) {
        lamp(d, side * halfWidth, d < 420 || d > r.length - 420 ? amber : warm)
        if (d % 120 === 15) lamp(d, side * 34, blue)
      }
      lamp(d, 0, warm)
    }
    for (const dir of [-1, 1]) {
      const end = dir < 0 ? 0 : r.length
      for (let i = -6; i <= 6; i++) lamp(end, i * 3.65, green)
      for (let i = 1; i <= 15; i++) {
        const span = i % 5 === 0 ? 4 : 1
        for (let j = -span; j <= span; j++) lamp(end + i * dir * 30, j * 2.5, warm)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const night = { value: 0 }
  const lights = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: { night },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float night;
      varying vec3 tint;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
      #include <logdepthbuf_vertex>
        gl_PointSize=clamp(220./-p.z,2.,12.)*(1.+night);
        tint=color*(.48+.52*night)*(1.-smoothstep(2800.,6200.,-p.z));
      }
    `,
      fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying vec3 tint;
      void main(){
      #include <logdepthbuf_fragment>

        float d=2.*distance(gl_PointCoord,vec2(.5));
        float glow=1.-smoothstep(.0,1.,d);
        gl_FragColor=vec4(tint,glow*glow);
        #include <colorspace_fragment>
      }
    `,
    }),
  )
  return { lights, night }
}

// A single soft silhouette follows the high wing, fuselage and stabilizer.
// Its penumbra grows on liftoff, with no full-city shadow map to render.
function aircraftShadow(scene: THREE.Scene, ground: Ground) {
  const height = { value: 0 },
    offset = { value: new THREE.Vector2() },
    strength = { value: 0 }
  const material = new THREE.ShaderMaterial({
    uniforms: { height, offset, strength },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 local;
      void main() {
        local = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform vec2 offset;
      uniform float height, strength;
      varying vec2 local;
      float box(vec2 p,vec2 span) {
        vec2 q = abs(p)-span;
        return length(max(q,0.))+min(max(q.x,q.y),0.);
      }
      void main() {
      #include <logdepthbuf_fragment>

        vec2 p = local-offset*1.2;
        float wing = box(p+vec2(0.,.75),vec2(5.45,.93-.05*abs(p.x)))-.13;
        float body = box(local,vec2(.58-.12*max(local.y,0.),3.))- .15;
        float tail = box(local-vec2(0.,3.35),vec2(1.9,.63-.16*abs(local.x)))-.1;
        float softness = .12+height*.05;
        float shade = 1.-smoothstep(-softness,softness,min(body,min(wing,tail)));
        vec2 wheel = local+offset*height;
        float front = length(vec2(abs(wheel.x)-1.25,wheel.y+1.25));
        float rear = length(wheel-vec2(0.,3.8));
        float contact = 1.-smoothstep(.05,.39,min(front,rear*1.5));
        shade += (1.-smoothstep(1.4,2.,height))*contact;
        gl_FragColor = vec4(.025,.036,.055,strength*shade);
        #include <colorspace_fragment>
      }
    `,
  })
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(20, 18).rotateX(-Math.PI / 2), material)
  decal.visible = false
  scene.add(decal)
  return (night: number, flight?: Flight, sun?: THREE.Vector3) => {
    decal.visible = false
    if (!flight || !sun) return
    const { x, y, z, heading } = flight
    const h = Math.max(0, y - runwayHeight(ground, x, z))
    if (h > 30) return
    const scale = -(1 - night) / Math.max(0.6, sun.y)
    const dx = sun.x * scale,
      dz = sun.z * scale
    const sx = x + dx * h,
      sz = z + dz * h
    const onStrip = runways.some(
      (r) => Math.abs(r.across(sx, sz)) < halfWidth && r.along(sx, sz) >= 0 && r.along(sx, sz) <= r.length,
    )
    const floor = onStrip ? runwayHeight(ground, sx, sz) : ground(sx, sz)
    offset.value.set(
      dx * Math.cos(heading) + dz * Math.sin(heading),
      dz * Math.cos(heading) - dx * Math.sin(heading),
    )
    height.value = h
    strength.value = (0.56 - 0.28 * night) * (1 - h / 30)
    decal.rotation.y = -heading
    decal.position.set(sx, floor + 0.045, sz)
    decal.visible = true
  }
}

export function createAirport(scene: THREE.Scene, ground: Ground) {
  const surface = batch(),
    markings = batch()
  for (const r of runways) {
    rectangle(surface, r, ground, 0, 0, r.length, 54)
    paintStrip(markings, r, ground)
  }
  const { lights, night } = runwayLights(ground)
  const shadow = aircraftShadow(scene, ground)
  scene.add(
    mesh(surface, new THREE.MeshLambertMaterial({ map: pavement() })),
    mesh(
      markings,
      new THREE.MeshLambertMaterial({
        color: 0xf7f6f1,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    ),
    lights,
  )
  return {
    update(darkness: number, flight?: Flight, sun?: THREE.Vector3) {
      night.value = darkness
      shadow(darkness, flight, sun)
    },
  }
}
