import * as THREE from 'three'
import type { Site } from './site.ts'
import { streetLight, streetShade } from './shadows.ts'
import type { CityLight } from './architecture.ts'

// One shared cutout of branching twigs with overlapping sprays of leaves.
// Each tree places these at different inclinations around its solid crown.
let texture: THREE.Texture | undefined
function leafTexture() {
  if (texture) return texture
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  let seed = 6731
  const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  // Keep all branches inside the sprite. Spaced, irregular leaf lobes
  // preserve a broken silhouette as the camera passes under the crown.
  ctx.lineCap = 'round'
  for (let i = 0; i < 27; i++) {
    const a = i * 2.4
    const r = Math.sqrt((i + 0.5) / 27)
    const x = 256 + 184 * r * Math.cos(a),
      y = 223 + 160 * r * Math.sin(a)
    const bend = x + (rand() - 0.5) * 75
    ctx.strokeStyle = '#79634b'
    ctx.lineWidth = 1.4 + rand() * 2.5
    ctx.beginPath()
    ctx.moveTo(256, 250)
    ctx.quadraticCurveTo(bend, 270, x, y)
    ctx.stroke()
    for (let j = 0; j < 7; j++) {
      const t = j * 2.4 + i
      const u = x + Math.cos(t) * rand() * 37,
        v = y + Math.sin(t) * rand() * 39
      ctx.beginPath()
      ctx.lineWidth = 1.1
      ctx.moveTo(x, y)
      ctx.lineTo(u, v)
      ctx.stroke()
      const shade = 0.49 + rand() * 0.38 + 0.2 * (1 - y / 512)
      for (let k = 0; k < 38; k++) {
        const angle = rand() * Math.PI * 2,
          radius = Math.sqrt(rand()) * 31
        const px = u + radius * Math.sin(angle),
          py = v + radius * Math.cos(angle)
        const tone = shade * (0.72 + rand() * 0.42)
        ctx.fillStyle = 'rgb(' + 226 * tone + ',' + 247 * tone + ',' + 214 * tone + ')'
        ctx.beginPath()
        ctx.ellipse(px, py, 1.9 + rand() * 2.8, 4.5 + rand() * 4, angle + rand(), 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
  // A second atlas cell holds the flowering borders. Crossed sprays
  // keep stems rooted when viewed from either side of the walk.
  ctx.translate(0, 512)
  for (let i = 0; i < 84; i++) {
    const x = 40 + 432 * rand(),
      y = 67 + 255 * rand()
    ctx.strokeStyle = '#486020'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(256 + (x - 256) * 0.73, 493)
    ctx.lineTo(x, y)
    ctx.stroke()
    for (let k = 0; k < 12; k++) {
      const t = k / 13
      ctx.fillStyle = ['#5f832c', '#789641', '#33521c', '#97ac40'][Math.floor(rand() * 4)]
      ctx.beginPath()
      ctx.ellipse(
        x + (256 - x) * t * 0.27 + (k % 2 ? 11 : -11),
        y + (492 - y) * t,
        9,
        22,
        (k % 2 ? 0.8 : -0.8) + 0.4 * rand(),
        0,
        2 * Math.PI,
      )
      ctx.fill()
    }
  }
  for (let i = 0; i < 46; i++) {
    const x = 55 + 400 * rand(),
      y = 55 + 215 * rand()
    ctx.fillStyle = ['#ffba22', '#fff5c8', '#fa5521', '#f78639'][i % 4]
    for (let k = 0; k < 8; k++) {
      const a = k * 0.785
      ctx.beginPath()
      ctx.ellipse(x + 12 * Math.cos(a), y + 10 * Math.sin(a), 10, 6, a, 0, 2 * Math.PI)
      ctx.fill()
    }
    ctx.fillStyle = '#ba5c10'
    ctx.beginPath()
    ctx.arc(x, y, 7, 0, Math.PI * 2)
    ctx.fill()
  }
  texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function parkLeaves(points: number[]) {
  const mesh = new THREE.BufferGeometry()
  const vertices: number[] = [],
    rgb: number[] = [],
    uv: number[] = []
  const tint = new THREE.Color()
  for (let i = 0; i < points.length; i += 7) {
    const [x, y, z, w, angle, tilt, color] = points.slice(i, i + 7)
    tint.setHex(color)
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      const dx = (a - 0.5) * w,
        dz = (b - 0.4) * w * Math.sin(tilt)
      vertices.push(
        x + dx * Math.cos(angle) + dz * Math.sin(angle),
        y + (b - 0.4) * w * Math.cos(tilt),
        z - dx * Math.sin(angle) + dz * Math.cos(angle),
      )
      uv.push(a, (b + (w < 1.5 ? 0 : 1)) * 0.5)
      rgb.push(tint.r, tint.g, tint.b)
    }
  }
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  mesh.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
  mesh.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  const material = new THREE.ShaderMaterial({
    fog: true,
    vertexColors: true,
    side: THREE.DoubleSide,
    uniforms: {
      ...streetLight,
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      leaves: { value: typeof document === 'undefined' ? null : leafTexture() },
      light: { value: new THREE.Color() },
    },
    vertexShader: `
      #include <common>
      #include <fog_pars_vertex>
      #include <logdepthbuf_pars_vertex>
      varying vec2 tex;
      varying vec3 tint,world;
      void main(){
        tex=uv;
        world=(modelMatrix*vec4(position,1.)).xyz;
        tint=color*(.51+.67*uv.y);
        vec4 mvPosition=viewMatrix*vec4(world,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <logdepthbuf_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      #include <fog_pars_fragment>
      ${streetShade}
      uniform sampler2D leaves;
      uniform vec3 light;
      varying vec2 tex;
      varying vec3 tint,world;
      void main(){
        vec4 t=texture2D(leaves,tex);
        // Thin outer twigs before the square edge of the cutout.
        vec2 cell=vec2(tex.x,fract(tex.y*2.));
        vec2 rim=min(cell,1.-cell);
        if(t.a*smoothstep(.0,.04,min(rim.x,rim.y))<.36) discard;
        #include <logdepthbuf_fragment>
        vec3 col=t.rgb*tint*light*(1.-.52*streetShadow(world,vec3(0.,1.,0.)));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
  const update = (light: CityLight) =>
    material.uniforms.light.value.copy(light.sunColor).multiplyScalar(0.84).add(light.ambient)
  return { model: new THREE.Mesh(mesh, material), update }
}

export function planeTree(s: Site, x: number, z: number, h: number, base = 0.37) {
  const radius = h * (0.281 + 0.037 * Math.cos(x * 13 + z))
  const bark = 0x645043
  s.round(x, base - 0.18, z, h * 0.028, h * 0.011, h * 0.65, bark, 10)
  s.round(x, base - 0.11, z, h * 0.044, h * 0.023, h * 0.064, bark, 10)
  for (let j = 0; j < 5; j++) {
    const t = j * 1.256 + x
    s.box(x + 0.36 * Math.cos(t), base - 0.04, z - 0.36 * Math.sin(t), 1, 0.14, 0.15, bark, t, -0.22)
  }
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4 + x
    const u = Math.cos(a),
      v = -Math.sin(a)
    const y = base + h * (0.25 + i * 0.048)
    const r = radius * (1 + 0.16 * Math.sin(i + z))
    const cx = x + u * r * 0.77,
      cz = z + v * r * 0.77,
      cy = y + r * 0.75
    s.box(x + u * r * 0.46, y + r * 0.28, z + v * r * 0.46, h * 0.34, h * 0.015, h * 0.015, bark, a, 0.63)
    s.box(cx, y + r * 0.8, cz, h * 0.2, h * 0.01, h * 0.01, bark, a - 0.59, 1.17)
    s.cluster(cx, cy, cz, r * 0.42, r * 0.41, r * 0.42, [0x273e29, 0x304d26, 0x3a5028][i % 3])
    for (let j = 0; j < 4; j++) {
      const direction = a + j * 1.57
      s.sprays.push(
        cx + r * 0.32 * Math.sin(direction),
        cy - 0.29 * r,
        cz + r * 0.32 * Math.cos(direction),
        r * (1.74 + 0.25 * Math.cos(j + x)),
        direction,
        j === 0 ? 1.3 : 0.28 + 0.25 * Math.sin(i + j),
        [0x5a844e, 0x8caa57, 0x507644, 0x6c9157, 0x97b45b][(i + 2 * j) % 5],
      )
    }
  }
}
