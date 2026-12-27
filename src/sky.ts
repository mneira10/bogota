import * as THREE from 'three'

type Lighting = {
  night: number
  sunDirection: THREE.Vector3
  sunColor: THREE.Color
  ambient: THREE.Color
}

function generator(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}

function field(data: Uint8Array, w: number, h: number) {
  const texture = new THREE.DataTexture(data, w, h)
  texture.wrapS = THREE.RepeatWrapping
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

// Two band-limited, seamless noise fields and two channels of finer grain.
// Precompute once for the whole landscape instead of evaluating many octaves per pixel.
let grain: THREE.DataTexture | undefined
export function landscapeNoise() {
  if (grain) return grain
  const size = 256
  const data = new Uint8Array(size * size * 4)
  const rand = generator(572)
  const gradients = Float32Array.from({ length: size * size }, () => rand() - 0.5)
  function sample(x: number, y: number, width: number, offset: number) {
    const u = (x * width) / size,
      v = (y * width) / size
    const ix = Math.floor(u),
      iy = Math.floor(v)
    const nx = (ix + 1) % width,
      ny = (iy + 1) % width
    const a = THREE.MathUtils.smoothstep(u - ix, 0, 1),
      b = THREE.MathUtils.smoothstep(v - iy, 0, 1)
    const row0 = ((iy + offset) % size) * size
    const row1 = ((ny + offset) % size) * size
    return (
      (gradients[row0 + ix] * (1 - a) + gradients[row0 + nx] * a) * (1 - b) +
      (gradients[row1 + ix] * (1 - a) + gradients[row1 + nx] * a) * b
    )
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (x + y * size) * 4
      for (let ch = 0; ch < 2; ch++) {
        let value = 0.5,
          amplitude = 0.64
        for (let n = 8; n <= 128; n *= 2) {
          value += sample(x, y, n, n + ch * 97) * amplitude
          amplitude *= 0.58
        }
        data[i + ch] = THREE.MathUtils.clamp(value * 255, 0, 255)
      }
      data[i + 2] = rand() * 255
      data[i + 3] = rand() * 255
    }
  grain = field(data, size, size)
  grain.wrapT = THREE.RepeatWrapping
  return grain
}

// Project overlapping lobes into a seamless sky atlas. Store optical depth and
// light exposure separately so wisps and dark undersides take on the time of day.
function cloudBanks() {
  const width = 1536,
    height = 384,
    rand = generator(928)
  const data = new Uint8Array(width * height * 4)
  function puff(x: number, y: number, w: number, h: number, strength: number) {
    for (let j = Math.max(0, Math.floor(y - h)); j <= Math.min(height - 1, y + h); j++) {
      for (let i = Math.floor(x - w); i <= x + w; i++) {
        const dx = (i - x) / w,
          dy = (j - y) / h
        const depth = 1 - dx * dx - dy * dy
        if (depth <= 0) continue
        const ix = (((i + width) % width) + j * width) * 4
        const weight = strength * Math.min(1, depth * 1.2)
        const exposure = THREE.MathUtils.clamp(0.54 + dy * 0.48 - dx * 0.12, 0, 1)
        data[ix] += (255 - data[ix]) * weight
        data[ix + 1] += (255 * exposure - data[ix + 1]) * Math.sqrt(weight)
      }
    }
  }
  for (let i = 0; i < 44; i++) {
    const x = ((i * 0.61803399) % 1) * width
    const y = 25 + rand() ** 1.5 * 176
    const size = 14 + rand() * 36
    const span = size * (1.3 + rand() * 1.5)
    puff(x, y, span, size * 0.23, 0.55)
    for (let k = 0; k < 16; k++) {
      const t = rand() * 2 - 1
      const r = size * (0.14 + rand() * 0.57) * (1 - 0.53 * Math.abs(t))
      puff(x + t * span * 0.91, y + r * (rand() + 0.1), r * (1 + rand()), r, 0.88)
    }
  }
  return field(data, width, height)
}

const skyFragment = `
  varying vec3 ray;
  uniform vec3 solar;
  uniform vec3 horizon;
  uniform float dusk, night, wind;
  uniform sampler2D noiseMap, banks;

  vec3 palette(vec3 daylight, vec3 sunset, vec3 midnight) {
    return mix(mix(daylight,sunset,dusk),midnight,night);
  }

  float stars(vec2 uv) {
    vec2 cell = floor(uv);
    vec3 r = fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
    r += dot(r,r.yxz+33.33);
    r = fract((r.xxy+r.yzz)*r.zyx);
    vec2 p = fract(uv) - (.2+.6*r.xy);
    return smoothstep(.954,1.,r.z) * exp(-dot(p,p)*97.);
  }

  void main(){
    vec3 d = normalize(ray);
    float height = max(d.y,0.);
    float sun = max(dot(d,solar),0.);
    float moon = max(dot(d,-solar),0.);
    float azimuth = atan(d.x,-d.z) / 6.2831853;
    float elevation = asin(clamp(height,0.,1.)) / 1.5707963;
    vec2 uv = vec2(azimuth,elevation);
    vec3 low = palette(vec3(.29,.69,.95), vec3(.80,.39,.47),vec3(.060,.097,.19));
    vec3 high = palette(vec3(.047,.31,.66),vec3(.12,.18,.41),vec3(.009,.018,.062));
    vec3 sky = mix(horizon, low, 1.-exp(-6.5*height));
    sky = mix(sky,high,1.-exp(-1.96*height));
    vec3 glare = mix(vec3(.37,.36,.28),vec3(.68,.38,.12),dusk)*(1.-night);
    sky += glare*(.47*pow(sun,4.)+.56*pow(sun,25.)+.9*pow(sun,425.));
    sky += dusk*(1.-night)*vec3(.25,.11,.046)*exp(-height*8.);
    float disk = smoothstep(.99981,.99984,sun);
    sky = mix(sky,vec3(1.,.986,.857),disk*(1.-night));
    sky += night*vec3(.68,.79,1.)*(.16*pow(moon,62.)+.81*smoothstep(.9998,.99985,moon));
    sky += night*vec3(.76,.85,1.)*stars(d.xz/(1.+height)*155.)*smoothstep(.02,.2,height);

    // Advect the large masses slowly, eroding their edges with smaller, faster eddies.
    vec2 coord = vec2(uv.x+wind,uv.y);
    // Explicit filtering avoids a spurious mip transition across the azimuth wrap.
    vec2 warp = textureLod(noiseMap,coord*vec2(7.,1.75)+vec2(wind*6.,0.),0.).rg-.5;
    vec2 detail = textureLod(noiseMap,coord*vec2(42.,10.5)+warp*.33,.8).rg-.5;
    vec2 dist = (warp+.24*detail)*vec2(.011,.040);
    vec2 samples = textureLod(banks,coord+dist,0.).rg;
    float density = samples.r + (warp.y+detail.x*.6)*.31;
    float opacity = smoothstep(.15,.78,density)*smoothstep(.025,.13,height);
    float light = smoothstep(.08,.84,samples.g - .33*warp.x + .14*detail.y);
    vec3 base = palette(vec3(.59,.73,.84),vec3(.44,.27,.40),vec3(.061,.085,.151));
    vec3 crest = palette(vec3(1.,1.,.99),vec3(1.,.67,.42),vec3(.129,.176,.28));
    vec3 cumulus = mix(base,crest,light) + glare*.53*pow(sun,4.);
    cumulus += night*vec3(.11,.14,.22)*pow(moon,10.);
    vec2 cirrusUV = d.xz / (.16+height) * vec2(.36,.14) + wind*2.;
    vec2 cirrus = texture2D(noiseMap,cirrusUV).rg;
    sky = mix(sky,crest,.21*smoothstep(.53,.84,cirrus.x+cirrus.y*.28)*smoothstep(.05,.35,height));
    sky = mix(sky,cumulus,opacity);
    gl_FragColor = vec4(sky,1.);
  }
`

export function createSky(scene: THREE.Scene) {
  const uniforms = {
    solar: { value: new THREE.Vector3() },
    horizon: { value: new THREE.Color() },
    dusk: { value: 0 },
    night: { value: 0 },
    wind: { value: 0 },
    noiseMap: { value: landscapeNoise() },
    banks: { value: cloudBanks() },
  }
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position,1.);
        gl_Position = p.xyww;
      }`,
      fragmentShader: skyFragment,
    }),
  )
  dome.frustumCulled = false
  // Draw after the opaque world to shade only the pixels above the skyline.
  dome.renderOrder = 1000
  const sun = new THREE.DirectionalLight(0xffffff, Math.PI)
  const fill = new THREE.HemisphereLight(0xffffff, 0xffffff, Math.PI)
  const fog = new THREE.FogExp2(0xb4d7e7, 0.000205)
  scene.fog = fog
  scene.background = fog.color
  scene.add(dome, sun, fill)
  const lighting: Lighting = {
    night: 0,
    sunDirection: sun.position,
    sunColor: sun.color,
    ambient: fill.color,
  }
  const solar = uniforms.solar.value
  const horizon = uniforms.horizon.value
  const target = new THREE.Color()
  return (_camera: THREE.Camera, elapsedSeconds: number, hour = 10.5) => {
    const angle = ((hour - 6) * Math.PI) / 12
    const altitude = Math.sin(angle)
    solar.set(Math.cos(angle), altitude, -0.32 * altitude).normalize()
    const night = 1 - THREE.MathUtils.smoothstep(altitude, -0.26, 0.12)
    const dusk = 1 - THREE.MathUtils.smoothstep(altitude, 0.04, 0.48)
    uniforms.wind.value = elapsedSeconds * 0.000084
    uniforms.dusk.value = dusk
    uniforms.night.value = lighting.night = night
    horizon
      .setRGB(0.733, 0.855, 0.906)
      .lerp(target.setRGB(0.931, 0.647, 0.516), dusk)
      .lerp(target.setRGB(0.089, 0.136, 0.232), night)
    fog.color.copy(horizon).convertSRGBToLinear()
    fog.density = 0.000204 + 0.000018 * dusk - 0.000051 * night
    sun.position.copy(solar).multiplyScalar(altitude < 0 ? -1 : 1)
    sun.color
      .setRGB(0.845, 0.78, 0.675)
      .lerp(target.setRGB(1.07, 0.455, 0.16), dusk)
      .lerp(target.setRGB(0.056, 0.075, 0.14), night)
      .multiplyScalar(THREE.MathUtils.smoothstep(Math.abs(altitude), 0, 0.079))
    fill.color
      .setRGB(0.44, 0.457, 0.51)
      .lerp(target.setRGB(0.36, 0.251, 0.298), dusk)
      .lerp(target.setRGB(0.042, 0.061, 0.11), night)
    fill.groundColor.copy(fill.color).multiply(target.setRGB(1.015, 0.76, 0.63))
    return lighting
  }
}
