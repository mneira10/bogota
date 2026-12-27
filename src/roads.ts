import * as THREE from 'three'
import { landscapeNoise } from './sky.ts'
import type { Ground } from './geography.ts'
import { along, type Street, type Streets } from './streets.ts'

const roadMaterial = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  fog: true,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -2,
  uniforms: {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    grain: { value: landscapeNoise() },
    headlights: { value: new THREE.Vector4() },
    night: { value: 0 },
    sunTint: { value: new THREE.Color() },
  },
  vertexShader: `
  #include <fog_pars_vertex>
  attribute vec4 lane;
  attribute float junction;
  varying vec4 vLane;
  varying float margin;
  varying vec2 world;
  void main(){
    world=position.xz;
    vLane=lane;
    margin=junction;
    vec4 mvPosition=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
  }`,
  fragmentShader: `
  #include <fog_pars_fragment>
  varying vec4 vLane;
  varying float margin;
  varying vec2 world;
  uniform float night;
  uniform sampler2D grain;
  uniform vec3 sunTint;
  uniform vec4 headlights;
  float hash(vec2 p) {
    vec3 a = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  void main(){
    float crossRoad=vLane.x;
    float x=abs(crossRoad),w=vLane.z,t=vLane.y;
    bool bus=vLane.w>1.5;
    bool oneWay=vLane.w>.5;
    float aa=clamp(fwidth(x),.01,.65);
    float detail=1.-smoothstep(40.,270.,vFogDepth);
    vec4 sample1=texture2D(grain,world*.26)-.5;
    float noise=(sample1.b*.108+sample1.r*.048)*detail;
    float blocks=hash(floor(world*2.))-.5;
    float paint=smoothstep(-.15,1.45,margin);
    vec3 base=vec3(.094,.106,.12);
    vec3 asphalt=bus?mix(base,vec3(.141,.096,.084),paint):base;
    vec3 color=asphalt+noise+blocks*.012*detail;
    if(x>w){
      vec2 slab=abs(fract(world*.89)-.5);
      float seam=smoothstep(.47,.49,max(slab.x,slab.y));
      color=mix(vec3(.38,.34,.29),vec3(.255,.23,.2),seam*detail);
      color += noise + .035*blocks;
      if(x<w+.2) color=vec3(.53,.48,.37);
    }else{
      float line=1.-smoothstep(.07,.07+aa,abs(x-w+.29));
      float lane=1.-smoothstep(.07,.07+aa,x);
      float dash=mix(1.-smoothstep(3.7,3.96,mod(t,9.)),.4,1.-detail);
      vec3 marking=oneWay?vec3(.82,.8,.69):vec3(1.,.61,.11);
      if(w>=5.5 && oneWay) lane=1.-smoothstep(.07,.07+aa,abs(x-w/3.));
      if(oneWay) lane*=dash;
      if(w<3.3)lane=0.;
      float faded=.8*min(1.,.21/aa);
      color=mix(color,marking,faded*lane);
      color=mix(color,bus?vec3(.88,.5,.08):vec3(.78,.76,.65),line*faded);
      if(!bus && t>7. && t<10. && x<w-.55 && w>3.5){
        color=mix(color,vec3(.72,.7,.62),detail*.7*step(.48,fract(crossRoad)));
      }
    }
    color=mix(base+noise+blocks*.012*detail,color,paint);
    float lampX=distance(crossRoad,w-.6);
    float pool=exp(-.016*(lampX*lampX+pow(abs(mod(t,36.)-18.),2.)));
    vec3 day=color*sunTint;
    vec3 lit=color*(vec3(.105,.145,.23)+paint*pool*vec3(.85,.53,.25));
    vec2 delta=world-headlights.xy;
    float ahead=dot(delta,headlights.zw);
    float sideDist=abs(dot(delta,vec2(-headlights.w,headlights.z)));
    float beam=smoothstep(1.6,3.,ahead)*(1.-smoothstep(4.,31.,ahead))*(1.-smoothstep(max(1.,ahead*.19),max(2.,ahead*.44),sideDist));
    lit+=beam*color*vec3(1.6,1.43,1.14);
    gl_FragColor=vec4(mix(day,lit,night),1.);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`,
})

function roadMesh(roads: Street[], ground: Ground, near: boolean, streets: Streets) {
  const junction: number[] = []
  const positions: number[] = [],
    lanes: number[] = [],
    indices: number[] = []
  for (const s of roads) {
    const type = s.bus ? 2 : s.oneWay ? 1 : 0
    const extra = s.bus ? 0.15 : s.half < 4 ? 1.65 : 2.25
    const width = s.half
    const across = near ? [-width - extra, -width, 0, width, width + extra] : [-width, width]
    const count = Math.max(1, Math.ceil(s.length / (near ? 3 : 24)))
    const lift = 0.095 + ((s.id * 37) % 47) * 0.0009
    for (let j = 0; j <= count; j++) {
      const t = ((s.length + 1.2) * j) / count - 0.6
      for (let a = 0; a < across.length; a++) {
        const offset = across[a]
        const x = s.x + s.dx * t - s.dz * offset,
          z = s.z + s.dz * t + s.dx * offset
        const y = ground(x, z) + (Math.abs(offset) > width ? 0.044 : lift)
        const i = positions.length / 3
        junction.push(near ? Math.min(4, streets.clearance(x, z, s)) : 4)
        positions.push(x, y, z)
        lanes.push(offset, t, width, type)
        if (j && a) indices.push(i - across.length - 1, i - 1, i, i - across.length - 1, i, i - across.length)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('junction', new THREE.Float32BufferAttribute(junction, 1))
  geometry.setAttribute('lane', new THREE.Float32BufferAttribute(lanes, 4))
  geometry.setIndex(indices)
  geometry.computeBoundingSphere()
  return new THREE.Mesh(geometry, roadMaterial)
}

function lampPoints(streets: Street[], ground: Ground, network: Streets) {
  const locations: number[] = []
  for (const s of streets) {
    if (s.bus || s.half < 3.5) continue
    for (let t = 18; t < s.length - 5; t += 36) {
      const p = along(s, t, s.half + 0.65)
      if (network.clearance(p.x, p.z) < 0.35) continue
      locations.push(p.x, ground(p.x, p.z) + 7, p.z)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(locations, 3))
  const glow = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: { night: { value: 0 } },
    vertexShader: `void main(){
     vec4 view=modelViewMatrix*vec4(position,1.);
     gl_PointSize=clamp(2800./max(-view.z,1.),3.,70.);
     gl_Position=projectionMatrix*view;
   }`,
    fragmentShader: `uniform float night;
   void main(){
     float r=length(gl_PointCoord-.5);
     gl_FragColor=vec4(1.,.74,.36,night*(.48*exp(-7.*r)+exp(-22.*r)));
   }`,
  })
  return new THREE.Points(geometry, glow)
}

function lampPosts(streets: Street[], ground: Ground, network: Streets) {
  const poles: THREE.Matrix4[] = [],
    fixtures: THREE.Matrix4[] = []
  const column = new THREE.CylinderGeometry(0.065, 0.114, 1, 7).translate(0, 0.5, 0)
  for (const s of streets) {
    if (s.bus || s.half < 3.5) continue
    for (let t = 18; t < s.length - 5; t += 36) {
      const p = along(s, t, s.half + 0.65),
        y = ground(p.x, p.z)
      if (network.clearance(p.x, p.z) < 0.35) continue
      poles.push(new THREE.Matrix4().makeScale(1, 7, 1).setPosition(p.x, y, p.z))
      fixtures.push(
        new THREE.Matrix4()
          .makeRotationY(-Math.atan2(s.dx, -s.dz))
          .setPosition(p.x + s.dz * 0.48, y + 7, p.z - s.dx * 0.48),
      )
    }
  }
  const post = new THREE.InstancedMesh(
    column,
    new THREE.MeshLambertMaterial({ color: 0x45515c }),
    poles.length,
  )
  const lamp = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.42, 0.22, 0.4),
    new THREE.MeshLambertMaterial({ color: 0x9eacaf, emissive: 0xffc468 }),
    fixtures.length,
  )
  poles.forEach((m, i) => post.setMatrixAt(i, m))
  fixtures.forEach((m, i) => lamp.setMatrixAt(i, m))
  return { post, lamp }
}

// Keep a local cache of tiles. Distant streets remain visible in the baked map.
export function createRoads(scene: THREE.Scene, streets: Streets, ground: Ground) {
  const size = 384
  const buckets = new Map<number, Street[]>()
  const tile = (x: number, z: number) => x * 1024 + z
  for (const s of streets.edges) {
    const key = tile(
      Math.floor((s.x + (s.dx * s.length) / 2) / size),
      Math.floor((s.z + (s.dz * s.length) / 2) / size),
    )
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key)!.push(s)
  }
  const cache = new Map<
    number,
    {
      near: boolean
      road: THREE.Mesh
      lights: ReturnType<typeof lampPoints>
      posts?: ReturnType<typeof lampPosts>
    }
  >()
  let lastX = Infinity,
    lastZ = Infinity,
    lastMode = false
  const remove = (key: number) => {
    const entry = cache.get(key)
    if (!entry) return
    for (const mesh of [entry.road, entry.lights, entry.posts?.post, entry.posts?.lamp]) {
      if (!mesh) continue
      scene.remove(mesh)
      mesh.geometry.dispose()
      if (mesh !== entry.road) (mesh.material as THREE.Material).dispose()
      if (mesh instanceof THREE.InstancedMesh) mesh.dispose()
    }
    cache.delete(key)
  }
  function rebuild(x: number, z: number, local: boolean) {
    const used = new Set<number>()
    const ix = Math.floor(x / size),
      iz = Math.floor(z / size)
    const range = local ? 3 : 6
    for (let i = ix - range; i <= ix + range; i++) {
      for (let j = iz - range; j <= iz + range; j++) {
        const key = tile(i, j),
          bucket = buckets.get(key)
        if (!bucket) continue
        const distance = Math.hypot(x - (i + 0.5) * size, z - (j + 0.5) * size)
        const near = local && distance < 610
        if (distance > (local ? 1230 : 2240)) continue
        const all = distance < 1100
        const id = key * 2 + Number(all)
        used.add(id)
        if (cache.get(id)?.near === near) continue
        remove(id)
        const segments = all ? bucket : bucket.filter((s) => s.half >= 4 || s.bus)
        if (!segments.length) continue
        const road = roadMesh(segments, ground, near, streets)
        const lights = lampPoints(segments, ground, streets)
        const posts = near ? lampPosts(segments, ground, streets) : undefined
        scene.add(road, lights)
        if (posts) scene.add(posts.post, posts.lamp)
        cache.set(id, { near, road, lights, posts })
      }
    }
    for (const key of cache.keys()) if (!used.has(key)) remove(key)
  }
  return (x: number, z: number, local: boolean, night: number, sunColor: THREE.Color, heading?: number) => {
    if (Math.hypot(x - lastX, z - lastZ) > 110 || local !== lastMode) {
      rebuild(x, z, local)
      lastX = x
      lastZ = z
      lastMode = local
    }
    roadMaterial.uniforms.headlights.value.set(
      x,
      z,
      heading === undefined ? 0 : Math.sin(heading),
      heading === undefined ? 0 : -Math.cos(heading),
    )
    roadMaterial.uniforms.night.value = night
    roadMaterial.uniforms.sunTint.value.copy(sunColor).multiplyScalar(0.5).addScalar(0.56)
    for (const { lights, posts } of cache.values()) {
      lights.visible = night > 0.02
      lights.material.uniforms.night.value = night
      if (posts) posts.lamp.material.emissiveIntensity = night * 2
    }
  }
}
