import * as THREE from 'three'
import { type Ground, sites, footprintOf } from './geography.ts'
import { createLandmark } from './landmarks.ts'

const footprints = sites.map(footprintOf)
const tileSize = 768
const tileKey = (x: number, z: number) => Math.floor(x / tileSize) * 100 + Math.floor(z / tileSize)
const tower = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
const tree = new THREE.IcosahedronGeometry(1, 0).translate(0, 1, 0)
const foliage = new THREE.MeshLambertMaterial({ flatShading: true })

// Render varied façades from just a single box per building. Faded windows
// at long range keep the skyline clean even when each floor is sub-pixel.
const facade = new THREE.ShaderMaterial({
  fog: true,
  uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
  vertexShader: `
    #include <fog_pars_vertex>
    varying vec3 tint;
    varying vec3 dimensions;
    varying vec2 coord;
    varying vec3 side;
    void main(){
      dimensions = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position,1.);
      gl_Position = projectionMatrix * mvPosition;
      side = normalize(mat3(instanceMatrix) * normal);
      tint = instanceColor;
      coord = uv;
      if(abs(normal.x)>.5) dimensions.x = dimensions.z;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    #include <fog_pars_fragment>
    varying vec3 tint;
    varying vec3 dimensions;
    varying vec2 coord;
    varying vec3 side;
    void main(){
      float light = .38 + .65 * max(0., dot(side, normalize(vec3(-.72,.95,-.62))));
      vec3 color = tint;
      if (side.y > .5) {
        vec2 uv = abs(coord-.5)*dimensions.xz;
        float trim = min(dimensions.x*.5-uv.x,dimensions.z*.5-uv.y);
        color = mix(vec3(.83,.73,.61),color*.85+.1,smoothstep(.4,1.,trim));
        if(dimensions.y>26.) color = mix(color,vec3(.85,.81,.72),.7);
        if (uv.x<3. && uv.y<2. && dimensions.y>15.) color *= .65;
        light = 1.03;
      } else {
        vec2 units = coord * floor(dimensions.xy / vec2(3.8,3.7));
        vec2 edge = abs(fract(units)-.5);
        float visibility = 1.-smoothstep(.25,1.05,fwidth(units.y));
        float mask = (1.-smoothstep(.27,.36,edge.x))*(1.-smoothstep(.20,.30,edge.y));
        if(dimensions.y>52.) mask = (1.-smoothstep(.30,.43,edge.y))*.88;
        vec3 windowColor = vec3(.12,.22,.27) + .12*coord.y;
        color = mix(tint,windowColor,mix(.21,mask*.86,visibility));
        color *= .54 + .46*smoothstep(0.,.65,coord.y);
        if (coord.y > .975) color += .12;
      }
      gl_FragColor = vec4(color*light,1.);
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
})

const paint = [
  '#c3724d',
  '#de9868',
  '#d48762',
  '#f1d6a7',
  '#e6ad81',
  '#b76d4a',
  '#e4dad0',
  '#e59b6c',
  '#eedec3',
  '#d79569',
]
const highrise = ['#d7e2df', '#ecddca', '#d5d3c2', '#be7859', '#98b3b9', '#e8d9bd', '#e9b49a']
const leaves = ['#4a823f', '#73a54d', '#377561', '#70a34a', '#508544']
const matrix = new THREE.Matrix4()
const color = new THREE.Color()
const scale = new THREE.Vector3()
type Batch = { x: number; z: number; mesh: THREE.InstancedMesh; range: number }

function addBatches(
  scene: THREE.Scene,
  data: ArrayBuffer,
  ground: Ground,
  isTree: boolean,
  mark: (x: number, z: number, y: number, r: number) => void,
) {
  const groups = new Map<number, number[]>()
  const words = new Int16Array(data),
    bytes = new Uint8Array(data)
  const stride = isTree ? 2 : 4
  for (let i = 0; i < words.length; i += stride) {
    const x = words[i],
      z = words[i + 1]
    const padding = isTree ? 2 : Math.min(26, Math.max(bytes[2 * i + 4], bytes[2 * i + 5]) * 0.36)
    if (
      footprints.some(
        ({ site, radius, distance }) =>
          Math.abs(site.x - x) < radius + padding &&
          Math.abs(site.z - z) < radius + padding &&
          distance(x, z) < padding,
      )
    )
      continue
    const key = tileKey(x, z) + (!isTree && bytes[i * 2 + 7] > 5 ? 10000 : 0)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(i)
  }
  const batches: Batch[] = []
  for (const [key, entries] of groups) {
    const mesh = new THREE.InstancedMesh(isTree ? tree : tower, isTree ? foliage : facade, entries.length)
    const range = isTree ? 1850 : key > 5000 ? 6500 : 2900
    for (let index = 0; index < entries.length; index++) {
      const i = entries[index],
        x = words[i],
        z = words[i + 1]
      const y = ground(x, z)
      const hash = Math.abs((x * 73856093) ^ (z * 19349663))
      if (isTree) {
        const r = 4 + (hash % 43) * 0.1
        matrix.makeScale(r, r * 1.38, r).setPosition(x, y - 1, z)
        color.set(leaves[hash % leaves.length])
      } else {
        const w = bytes[2 * i + 4],
          d = bytes[2 * i + 5],
          angle = (bytes[2 * i + 6] * Math.PI) / 255
        const floors = bytes[2 * i + 7]
        const h = floors * (floors > 6 ? 3.6 : 3.85) + 2
        const palette = floors > 7 ? highrise : paint
        matrix
          .makeRotationY(-angle)
          .scale(scale.set(w, h + 5, d))
          .setPosition(x, y - 5, z)
        color.set(palette[hash % palette.length])
        if (h > 17) mark(x, z, y + h, Math.max(w, d) * 0.56)
      }
      mesh.setMatrixAt(index, matrix)
      mesh.setColorAt(index, color)
    }
    const x = (Math.floor(words[entries[0]] / tileSize) + 0.5) * tileSize
    const z = (Math.floor(words[entries[0] + 1] / tileSize) + 0.5) * tileSize
    mesh.computeBoundingSphere()
    batches.push({ mesh, x, z, range })
    scene.add(mesh)
  }
  return batches
}

export function createCity(scene: THREE.Scene, ground: Ground, buildings: ArrayBuffer, trees: ArrayBuffer) {
  // Sparse height grid for obstruction checks, shared independently of visual LOD.
  const obstacles = new Map<number, number>()
  function mark(x: number, z: number, y: number, r: number) {
    for (let i = Math.floor((x - r) / 24); i <= Math.floor((x + r) / 24); i++) {
      for (let j = Math.floor((z - r) / 24); j <= Math.floor((z + r) / 24); j++) {
        const key = i * 2000 + j
        obstacles.set(key, Math.max(obstacles.get(key) || 0, y))
      }
    }
  }
  const batches = [
    ...addBatches(scene, buildings, ground, false, mark),
    ...addBatches(scene, trees, ground, true, mark),
  ]
  for (const { site, radius, distance } of footprints) {
    const g = createLandmark(site.id)
    const y = ground(site.x, site.z)
    g.position.set(site.x, y, site.z)
    g.rotation.y = site.rotation
    g.scale.setScalar(site.scale)
    scene.add(g)
    for (let dx = -Math.ceil(radius / 24); dx <= Math.ceil(radius / 24); dx++) {
      for (let dz = -Math.ceil(radius / 24); dz <= Math.ceil(radius / 24); dz++) {
        const x = site.x + dx * 24,
          z = site.z + dz * 24
        if (distance(x, z) <= 18) mark(x, z, y + site.height * site.scale, 0)
      }
    }
  }
  return {
    obstacle: (x: number, z: number) => obstacles.get(Math.floor(x / 24) * 2000 + Math.floor(z / 24)) || 0,
    update(x: number, z: number) {
      for (const batch of batches) {
        batch.mesh.visible = (x - batch.x) ** 2 + (z - batch.z) ** 2 < batch.range ** 2
      }
    },
  }
}
