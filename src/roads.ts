import { slotCount } from './survey.ts'
import { bridgeBuilder } from './bridges.ts'
import { streetShade, streetLight } from './shadows.ts'
import { drape, type StripPoint } from './drape.ts'
import * as THREE from 'three'
import { landscapeNoise } from './sky.ts'
import type { Ground } from './geography.ts'
import { along, deckHeight, type Street, type Streets } from './streets.ts'

export const roadMaterial = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  fog: true,
  uniforms: {
    ...streetLight,
    surveyed: { value: Array.from({ length: slotCount }, () => new THREE.Vector3()) },
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    grain: { value: landscapeNoise() },
    headlights: { value: new THREE.Vector4() },
    night: { value: 0 },
    sunTint: { value: new THREE.Color() },
  },
  vertexShader: `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  #include <fog_pars_vertex>
  attribute vec4 lane;
  attribute vec2 junction;
  varying vec4 vLane;
  varying vec2 approach;
  varying vec2 world;
  varying float elevation;
  void main(){
    world=position.xz;
    elevation=position.y;
    vLane=lane;
    approach=junction;
    vec4 mvPosition=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*mvPosition;
    #include <logdepthbuf_vertex>
    #include <fog_vertex>
  }`,
  fragmentShader: `
  #include <logdepthbuf_pars_fragment>
  #include <fog_pars_fragment>
  ${streetShade}
  varying vec4 vLane;
  varying vec2 approach;
  varying vec2 world;
  varying float elevation;
  uniform vec3 surveyed[${slotCount}];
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
    #include <logdepthbuf_fragment>
    // Only replace ground strips after the corresponding survey is ready.
    // Elevated spans and ramps keep their own geometry.
    if(vLane.w<2.5 && approach.y> -1.5){
      for(int i=0;i<${slotCount};i++){
        vec2 d=abs(world-surveyed[i].xy);
        if(max(d.x,d.y)<surveyed[i].z) discard;
      }
    }
    float crossRoad=vLane.x;
    // Street half-widths are quantized in 50 cm steps. Perspective
    // interpolation can otherwise toggle paint within a single triangle.
    float x=abs(crossRoad),w=floor(vLane.z*2.+.5)*.5,t=vLane.y;
    float margin=approach.x;
    float stripeAA=clamp(.54*fwidth(crossRoad),.01,.32);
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
    if(vLane.w>2.5){
      // Surveyed asphalt, sidewalk, grass median, white/yellow paint, curb.
      color=base+noise*.66+.017*blocks;
      if(vLane.w>7.5) color=vec3(.46,.43,.37)+noise;
      else if(vLane.w>5.5) color=(vLane.w>6.5?vec3(.87,.60,.11):vec3(.81,.80,.71))+noise;
      else if(vLane.w>4.5){
        float lawn=texture2D(grain,world*.071).g;
        color=vec3(.126,.215,.055)*(.68+.64*lawn)+noise*.58;
      }else if(vLane.w>3.5){
        vec2 unit=mat2(.91,.415,-.415,.91)*world*vec2(1.6,2.4);
        vec2 joint=abs(fract(unit)-.5);
        float seam=smoothstep(.454,.497,max(joint.x,joint.y))*(1.-smoothstep(.08,.33,fwidth(unit.y)));
        color=vec3(.43,.369,.30)*(.96-.31*seam+.084*hash(floor(unit)))+noise;
      }
    }else if(x>w){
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
      if(!bus && approach.y>1.6 && approach.y<4.5 && x<w-.38 && w>=3.5){
        float stripe=1.-smoothstep(.245-stripeAA,.245+stripeAA,abs(fract(crossRoad)-.5));
        color=mix(color,vec3(.78,.76,.69),detail*.85*stripe);
      }
    }
    color=mix(base+noise+blocks*.012*detail,color,paint);
    float lampX=distance(crossRoad,w-.6);
    float pool=exp(-.016*(lampX*lampX+pow(abs(mod(t,36.)-18.),2.)));
    if(vLane.w>2.5) pool=.16+.64*pow(texture2D(grain,world*.00018).a,3.);
    vec3 day=color*sunTint*(1.-streetShadow(vec3(world.x,elevation,world.y),vec3(0.,1.,0.))*vec3(.52,.48,.38));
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

// At a bend both segments use the same bisector and half-width. At a
// crossing the paint stops short of the intersection, including tile seams.
function join(streets: Streets, s: Street, end: boolean) {
  const p = along(s, end ? s.length : 0)
  const others = []
  for (const road of streets.nearby(p.x, p.z, 0.02)) {
    if (road === s) continue
    const starts = Math.hypot(road.x - p.x, road.z - p.z) < 0.02
    const sign = starts === end ? 1 : -1
    others.push({ road, sign })
  }
  if (others.length === 1) {
    const { road, sign } = others[0]
    const dot = sign * (s.dx * road.dx + s.dz * road.dz)
    const slope = (sign * (s.dz * road.dx - s.dx * road.dz)) / Math.max(0.001, 1 + dot)
    const half = (s.half + road.half) * 0.5
    if (dot > -0.45 && Math.abs(slope) * (half + 2.25) < Math.min(s.length, road.length) * 0.46)
      return { slope, half, margin: -100, cap: false, extra: half < 4 ? 1.65 : 2.25 }
  }
  return {
    slope: 0,
    half: s.half,
    extra: s.half < 4 ? 1.65 : 2.25,
    margin: others.length ? Math.max(...others.map(({ road }) => road.half)) + 0.7 : -100,
    cap:
      others.length > 0 &&
      others.every(({ road }) => s.half > road.half || (s.half === road.half && s.id < road.id)),
  }
}

export function roadMesh(roads: Street[], ground: Ground, near: boolean, streets: Streets) {
  const bridges = bridgeBuilder(ground, streets, near)
  const junction: number[] = []
  const positions: number[] = [],
    lanes: number[] = [],
    indices: number[] = []
  for (const s of roads) {
    const type = s.bus ? 2 : s.oneWay ? 1 : 0
    const extra = s.bus ? 0.15 : s.half < 4 ? 1.65 : 2.25
    const width = s.half
    const across =
      near || s.bridge || s.ramp ? [-width - extra, -width, 0, width, width + extra] : [-width, width]
    const start = join(streets, s, false),
      finish = join(streets, s, true)
    const emit = (points: StripPoint[]) => {
      const first = positions.length / 3
      for (const { x, z, across, along, lift, margin } of points) {
        const i = positions.length / 3
        positions.push(x, ground(x, z) + lift, z)
        lanes.push(across, along, width, type)
        // Use distance along the centerline for both ends of a crossing.
        // The clearance fade varies across the road and would skew the stripes.
        // Reserve -2 for elevated roads so their decks survive the survey mask.
        const crossing =
          s.bridge || s.ramp
            ? -2
            : near && s.length > 24
              ? Math.max(-1, Math.min(along - start.margin, s.length - along - finish.margin))
              : -1
        junction.push(margin, crossing)
        if (i >= first + 2) indices.push(first, i - 1, i)
      }
    }
    function point(t: number, offset: number): StripPoint {
      const a = Math.max(0, 1 - t / Math.min(Math.max(8, Math.abs(start.slope) * 15), s.length * 0.5))
      const b = Math.max(
        0,
        1 - (s.length - t) / Math.min(Math.max(8, Math.abs(finish.slope) * 15), s.length * 0.5),
      )
      const half = width + (start.half - width) * a + (finish.half - width) * b
      const pavement = s.bus ? extra : extra + (start.extra - extra) * a + (finish.extra - extra) * b
      const lateral = Math.sign(offset) * (half + (Math.abs(offset) > width ? pavement : 0))
      const run = t + lateral * (start.slope * a + finish.slope * b)
      const p = along(s, run, lateral)
      const margin = Math.min(t - start.margin, s.length - t - finish.margin)
      const walk = Math.abs(offset) > width
      return {
        ...p,
        across: offset,
        along: t,
        lift: (walk ? 0.045 : 0.125) + deckHeight(s, t),
        margin:
          near && !s.bridge ? Math.min(4, margin, streets.clearance(p.x, p.z, s)) : Math.min(12, margin),
      }
    }
    const count = Math.max(1, Math.ceil(s.length / (s.bridge || s.ramp ? 3.8 : near ? 4 : 18)))
    let row = across.map((offset) => point(0, offset))
    for (let j = 1; j <= count; j++) {
      const next = across.map((offset) => point((s.length * j) / count, offset))
      for (let i = 1; i < across.length; i++) drape([row[i - 1], row[i], next[i], next[i - 1]], emit)
      if (s.bridge || s.ramp)
        bridges.connect(
          s,
          row[0],
          row[row.length - 1],
          next[0],
          next[next.length - 1],
          (s.length * j) / count,
          (s.length * (j - 1)) / count,
        )
      row = next
    }
    // Cover the wedge between sharply angled streets without extending
    // either sidewalk across the other carriageway.
    for (const t of [start.cap ? 0 : -1, finish.cap ? s.length : -1]) {
      if (t < 0) continue
      const center = along(s, t)
      const circle = []
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6
        circle.push({
          x: center.x + width * Math.cos(a),
          z: center.z + width * Math.sin(a),
          across: 0,
          along: 0,
          lift: 0.115 + deckHeight(s, t),
          margin: -1,
        })
      }
      drape(circle, emit)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('junction', new THREE.Float32BufferAttribute(junction, 2))
  geometry.setAttribute('lane', new THREE.Float32BufferAttribute(lanes, 4))
  geometry.setIndex(indices)
  geometry.computeBoundingSphere()
  const road = new THREE.Mesh(geometry, roadMaterial)
  const structures = bridges.build()
  if (structures) road.add(structures)
  return road
}

function lampPoints(streets: Street[], ground: Ground, network: Streets) {
  const locations: number[] = []
  for (const s of streets) {
    if (s.bus || s.half < 3.5) continue
    for (let t = 18; t < s.length - 5; t += 36) {
      const p = along(s, t, s.half + 0.65)
      if (network.clearance(p.x, p.z) < 0.35) continue
      locations.push(p.x, ground(p.x, p.z) + deckHeight(s, t) + 7, p.z)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(locations, 3))
  const glow = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: { night: { value: 0 } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
   void main(){
     vec4 view=modelViewMatrix*vec4(position,1.);
     gl_PointSize=clamp(2800./max(-view.z,1.),3.,70.);
     gl_Position=projectionMatrix*view;
      #include <logdepthbuf_vertex>
   }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
   uniform float night;
   void main(){
      #include <logdepthbuf_fragment>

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
        y = ground(p.x, p.z) + deckHeight(s, t)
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
    for (const child of entry.road.children) (child as THREE.Mesh).geometry.dispose()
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
        const segments = all ? bucket : bucket.filter((s) => s.half >= 4 || s.bus || s.bridge || s.ramp)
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
