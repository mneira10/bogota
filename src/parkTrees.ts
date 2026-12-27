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
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  let seed = 6731
  const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  function shoot(x: number, y: number, angle: number, len: number, depth: number) {
    const u = x + Math.sin(angle) * len,
      v = y - Math.cos(angle) * len
    ctx.strokeStyle = '#696045'
    ctx.lineWidth = depth + 0.6
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(u, v)
    ctx.stroke()
    if (depth > 0) {
      for (let j = -1; j <= 1; j++)
        shoot(u, v, angle * 0.76 + j * (0.39 + 0.66 * rand()), len * (0.58 + rand() * 0.24), depth - 1)
      return
    }
    for (let i = 0; i < 48; i++) {
      const a = rand() * 6.28,
        r = rand() * 42
      const px = u + Math.sin(a) * r,
        py = v + Math.cos(a) * r
      const tone = 0.42 + 0.44 * rand() + 0.22 * (1 - py / 512)
      ctx.fillStyle = 'rgb(' + 230 * tone + ',' + 244 * tone + ',' + 205 * tone + ')'
      ctx.beginPath()
      ctx.ellipse(px, py, 3 + rand() * 3, 6 + rand() * 7, a + rand(), 0, Math.PI * 2)
      ctx.fill()
    }
  }
  for (let i = -1; i <= 1; i++) shoot(256, 482, i * 0.74, 100, 4)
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
      uv.push(a, b)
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
        vec2 rim=min(tex,1.-tex);
        if(t.a*smoothstep(.01,.135,min(rim.x,rim.y))<.42) discard;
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
  const radius = h * 0.27
  const bark = 0x645043
  s.round(x, base - 0.18, z, h * 0.029, h * 0.011, h * 0.65, bark, 10)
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
    s.cluster(cx, cy, cz, r * 0.42, r * 0.41, r * 0.42, [0x38512a, 0x465d32, 0x435630][i % 3])
    for (let j = 0; j < 4; j++) {
      const direction = a + j * 1.57
      s.sprays.push(
        cx + r * 0.32 * Math.sin(direction),
        cy - 0.29 * r,
        cz + r * 0.32 * Math.cos(direction),
        r * (1.97 + 0.23 * Math.cos(j + x)),
        direction,
        j === 0 ? 1.3 : 0.28 + 0.25 * Math.sin(i + j),
        [0x688142, 0x86a252, 0x658946, 0x749049, 0x96a958][(i + 2 * j) % 5],
      )
    }
  }
}
