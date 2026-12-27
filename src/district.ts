import * as THREE from 'three'
import { sites } from './geography.ts'

// One georeferenced aerial at a time. The two 640 m squares are disjoint.
// Only request optional surface photography when entering this part of Bogotá.
const districts = sites.filter((s) => s.id === 'usaquen' || s.id === 'parque93')
export function districtTextures() {
  const texture = () => ({ value: null as THREE.Texture | null })
  const uniforms = {
    aerial: texture(),
    masonryPhoto: texture(),
    plasterPhoto: texture(),
    lawnPhoto: texture(),
    aerialCentre: { value: new THREE.Vector2(1e6, 1e6) },
    hasMaterials: { value: false },
  }
  const loader = new THREE.TextureLoader()
  const load = async (id: string, repeat = false) => {
    const t = await loader.loadAsync('/world/north/' + id + '.jpg')
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
    return t
  }
  let loading = false,
    requested = '',
    retryAt = 0
  function update(x: number, z: number) {
    const site = districts.find((s) => Math.hypot(s.x - x, s.z - z) < 1250)
    if (!site || performance.now() < retryAt) return
    if (!loading && !uniforms.hasMaterials.value) {
      loading = true
      Promise.all(['red_brick', 'white_plaster_02', 'leafy_grass'].map((id) => load(id, true)))
        .then(([brick, plaster, lawn]) => {
          uniforms.masonryPhoto.value = brick
          uniforms.plasterPhoto.value = plaster
          uniforms.lawnPhoto.value = lawn
          uniforms.hasMaterials.value = true
        })
        .catch(() => {
          retryAt = performance.now() + 30000
        })
        .finally(() => {
          loading = false
        })
    }
    if (requested === site.id) return
    requested = site.id
    load(site.id)
      .then((t) => {
        if (requested !== site.id) {
          t.dispose()
          return
        }
        uniforms.aerial.value?.dispose()
        uniforms.aerial.value = t
        uniforms.aerialCentre.value.set(site.x, site.z)
      })
      .catch(() => {
        if (requested === site.id) {
          requested = ''
          retryAt = performance.now() + 30000
        }
      })
  }
  return { uniforms, update }
}

export const aerialShader = `
  uniform sampler2D aerial;
  uniform vec2 aerialCentre;
  vec3 districtPhoto(vec3 base, vec2 point, float strength) {
    vec2 d = point - aerialCentre;
    float blend = strength*(1.-smoothstep(264.,319.,max(abs(d.x),abs(d.y))));
    if(blend<=.001) return base;
    vec3 photo = texture2D(aerial, .5 + d * vec2(1.,-1.)/640.).rgb;
    // Preserve simulated sun and shadow direction. Lift baked shadows in the
    // orthoimage and suppress near-white highlights before relighting.
    vec3 albedo = min(vec3(.86),photo*1.08 + sqrt(photo)*.28 + .027);
    return mix(base,albedo,blend);
  }
`
