import * as THREE from 'three'
import { sites, type Ground } from './geography.ts'
import cells from './patches.json' with { type: 'json' }
import type { Street } from './streets.ts'
import { roadMaterial } from './roads.ts'
import {
  slotCount,
  surveyGeometry,
  surfaceAt,
  lanePosition,
  type Profiles,
  type Cell,
  type Layers,
} from './survey.ts'

const districts: Cell[] = [
  ...cells,
  ...sites
    .filter((s) => s.id === 'usaquen' || s.id === 'parque93')
    .map(({ id, x, z }) => ({ id, x, z, size: 640 })),
]

type Slot = {
  cell: Cell
  mesh?: THREE.Mesh
  layers?: Layers
  lanes?: Profiles
}

// One slot per nearby area. Photo, replacement streets and the exclusion
// rectangle become visible in the same frame. On failure keep the base city.
export function districtTextures(scene: THREE.Scene, ground: Ground) {
  const texture = () => ({ value: null as THREE.Texture | null })
  const uniforms = {
    aerial: { value: Array<THREE.Texture | null>(slotCount).fill(null) },
    aerialArea: { value: Array.from({ length: slotCount }, () => new THREE.Vector3()) },
    sharedEdges: { value: Array.from({ length: slotCount }, () => new THREE.Vector4()) },
    masonryPhoto: texture(),
    plasterPhoto: texture(),
    lawnPhoto: texture(),
    hasMaterials: { value: false },
  }
  const loader = new THREE.TextureLoader()
  const load = async (url: string, repeat = false) => {
    const t = await loader.loadAsync(url)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
    return t
  }
  const slots = Array<Slot | undefined>(slotCount).fill(undefined)
  const surveyed = roadMaterial.uniforms.surveyed.value
  const retry = new Map<Cell, number>()
  let loading = false,
    materialsRetry = 0,
    nextCheck = 0
  // Fade into the base map only at exposed edges of the loaded mosaic.
  function updateEdges() {
    const areas = uniforms.aerialArea.value
    areas.forEach(({ x, y, z: size }, i) => {
      const shared = (dx: number, dz: number) =>
        areas.some((a) => a.z === size && a.x === x + dx && a.y === y + dz) ? size : 0
      uniforms.sharedEdges.value[i].set(shared(-size, 0), shared(size, 0), shared(0, -size), shared(0, size))
    })
  }
  function release(i: number) {
    const mesh = slots[i]?.mesh
    if (mesh) {
      scene.remove(mesh)
      mesh.geometry.dispose()
    }
    uniforms.aerial.value[i]?.dispose()
    uniforms.aerial.value[i] = null
    uniforms.aerialArea.value[i].set(0, 0, 0)
    surveyed[i].set(0, 0, 0)
    slots[i] = undefined
    updateEdges()
  }
  async function request(i: number, cell: Cell) {
    const slot: Slot = { cell }
    slots[i] = slot
    const url = '/world/patches/' + cell.id + '/'
    const version = '?v=' + cell.revision
    let photo: THREE.Texture | undefined
    try {
      photo = await load(cell.revision ? url + 'aerial.jpg' + version : '/world/north/' + cell.id + '.jpg')
      if (slots[i] !== slot) {
        photo.dispose()
        return
      }
      if (cell.revision) {
        const response = await fetch(url + 'surface.json' + version)
        if (!response.ok) throw Error('Missing street geometry')
        const { layers, lanes }: { layers: Layers; lanes: Profiles } = await response.json()
        if (slots[i] !== slot) {
          photo.dispose()
          return
        }
        slot.mesh = new THREE.Mesh(surveyGeometry(cell, layers, ground), roadMaterial)
        slot.mesh.name = cell.id
        slot.layers = layers
        slot.lanes = lanes
        scene.add(slot.mesh)
        surveyed[i].set(cell.x, cell.z, cell.size / 2)
      }
      uniforms.aerial.value[i] = photo
      uniforms.aerialArea.value[i].set(cell.x, cell.z, cell.size)
      updateEdges()
      retry.delete(cell)
    } catch {
      photo?.dispose()
      if (slots[i] === slot) {
        retry.set(cell, performance.now() + 30000)
        release(i)
      }
    }
  }
  function update(x: number, z: number) {
    const now = performance.now()
    if (now < nextCheck) return
    nextCheck = now + 250
    const distance = (s: Cell) => Math.hypot(x - s.x, z - s.z)
    const near = districts
      .filter((s) => distance(s) < 1250)
      .sort((a, b) => distance(a) - distance(b))
      .slice(0, slotCount)
    slots.forEach((slot, i) => {
      if (slot && !near.includes(slot.cell)) release(i)
    })
    if (!near.length) return
    for (const cell of near) {
      if (slots.some((s) => s?.cell === cell) || (retry.get(cell) ?? 0) > now) continue
      void request(slots.indexOf(undefined), cell)
    }
    if (!loading && !uniforms.hasMaterials.value && now >= materialsRetry) {
      loading = true
      Promise.all(
        ['red_brick', 'white_plaster_02', 'leafy_grass'].map((id) =>
          load('/world/north/' + id + '.jpg', true),
        ),
      )
        .then(([brick, plaster, lawn]) => {
          uniforms.masonryPhoto.value = brick
          uniforms.plasterPhoto.value = plaster
          uniforms.lawnPhoto.value = lawn
          uniforms.hasMaterials.value = true
        })
        .catch(() => {
          materialsRetry = performance.now() + 30000
        })
        .finally(() => {
          loading = false
        })
    }
  }
  function surface(x: number, z: number) {
    for (const slot of slots) {
      if (!slot?.layers) continue
      const layer = surfaceAt(slot.cell, slot.layers, x, z)
      if (layer !== undefined) return layer
    }
  }
  function lane(road: Street, d: number, offset: number) {
    if (road.bus || road.bridge || road.ramp) return offset
    for (const slot of slots) {
      const samples = slot?.lanes?.[road.id]
      if (!slot || !samples) continue
      const { x, z, size } = slot.cell
      if (Math.max(Math.abs(road.x + road.dx * d - x), Math.abs(road.z + road.dz * d - z)) <= size / 2)
        return lanePosition(samples, d / road.length, Math.sign(offset))
    }
    return offset
  }
  return { uniforms, update, surface, lane }
}

// WebGL requires constant sampler indices. Coordinates and roof colours
// come from the same orthophoto at every level of detail.
export const aerialShader = `
  uniform sampler2D aerial[${slotCount}];
  uniform vec4 sharedEdges[${slotCount}];
  uniform vec3 aerialArea[${slotCount}];
  vec3 districtPhoto(vec3 base, vec2 point, float strength) {
    if(strength<=.001)return base;
    ${Array.from(
      { length: slotCount },
      (_, i) => `
    {
      vec3 area=aerialArea[${i}];
      vec2 d=point-area.xy;
      if(area.z>0. && max(abs(d.x),abs(d.y))<=area.z*.5){
        vec4 margins=area.z*.5+vec4(d.x,-d.x,d.y,-d.y)+sharedEdges[${i}];
        float edge=min(min(margins.x,margins.y),min(margins.z,margins.w));
        vec3 photo=texture2D(aerial[${i}],.5+d*vec2(1.,-1.)/area.z).rgb;
        vec3 albedo=min(vec3(.86),photo*1.08+sqrt(photo)*.28+.027);
        return mix(base,albedo,strength*smoothstep(0.,area.z*.08,edge));
      }
    }`,
    ).join('')}
    return base;
  }
`
