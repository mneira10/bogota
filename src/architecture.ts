import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type CityLight = {
  night: number
  sunDirection: THREE.Vector3
  sunColor: THREE.Color
  ambient: THREE.Color
}

// All shop names share one little alpha atlas. The rest of the masonry,
// windows and roof detail is calculated in metres in the façade shader.
function shopAtlas() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  ctx.font = 'bold 40px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = 'white'
  const names = ['PANADERÍA', 'CAFÉ', 'MERCADO', 'DROGUERÍA', 'LIBRERÍA', 'BICICLETAS', 'FRUTERÍA', 'FLORES']
  names.forEach((name, i) => ctx.fillText(name, 256, i * 64 + 47))
  return new THREE.CanvasTexture(canvas)
}

// The ridge only needs a second strip across the box. The remainder of the
// city fits in the same instance data as the original rectangular footprints.
export const tower = new THREE.BoxGeometry(1, 1, 1, 2).translate(0, 0.5, 0)
const roof = new THREE.BoxGeometry(1, 1, 1).translate(0, 2, 0)
const cornice = new THREE.BoxGeometry(1, 1, 1).translate(0, 3.75, 0)
export const nearbyTower = mergeGeometries([tower, roof, cornice])

function canopy(detail: boolean) {
  const clusters = [
    [0, 1.52, 0, 0.99, 0.97, 0.92],
    [-0.52, 1.49, 0.31, 0.59, 0.67, 0.65],
    [0.43, 1.79, -0.31, 0.67, 0.78, 0.63],
    [0.4, 1.3, 0.29, 0.62, 0.6, 0.67],
    [-0.25, 1.93, -0.33, 0.59, 0.64, 0.72],
  ]
  const lobes = clusters.slice(0, detail ? 5 : 1).map(([x, y, z, w, h, d]) => {
    const g = new THREE.SphereGeometry(1, detail ? 8 : 6, detail ? 5 : 4)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i),
        v = p.getY(i),
        t = p.getZ(i)
      const r = 1 + 0.078 * Math.sin(13 * u + 5 * v + 7 * t)
      p.setXYZ(i, x + w * u * r, y + h * v * r, z + d * t * r)
    }
    return g
  })
  // A single material batches trunks and leaf clusters. A negative UV is
  // reserved for bark so the canopy can descend below the first fork.
  const stem = new THREE.CylinderGeometry(0.043, 0.081, 1.54, detail ? 8 : 5, 1, true).translate(0, 0.65, 0)
  const wood = [stem]
  if (detail)
    for (let i = 0; i < 3; i++) {
      wood.push(
        new THREE.CylinderGeometry(0.019, 0.05, 0.88, 5, 1, true)
          .rotateZ(-0.67)
          .translate(0.255, 0.71, 0)
          .rotateY(i * 2.11),
      )
    }
  for (const g of wood) for (let i = 0; i < g.attributes.uv.count; i++) g.attributes.uv.setX(i, -1)
  return mergeGeometries([...wood, ...lobes])
}
export const tree = canopy(false)
export const nearbyTree = canopy(true)

const common = `
  #include <fog_pars_fragment>
  #ifndef USE_FOG
    #define vFogDepth length(cameraPosition-world)
  #endif
  uniform vec3 sunDirection;
  uniform vec3 sunColor;
  uniform vec3 ambient;
  uniform float night;
  varying vec3 tint;
  varying vec3 side;
  varying vec3 world;
  varying vec2 coord;
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031,.103,.0973));
    q += dot(q,q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  vec3 light(vec3 n) {
    return ambient * (.86+.14*n.y) + sunColor * max(0.,dot(n,sunDirection));
  }
`
const finish = `
    gl_FragColor = vec4(color,1.);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`
const vertexProjection = `
    vec4 mvPosition = viewMatrix * vec4(world,1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

export function materials() {
  const uniforms = {
    night: { value: 0 },
    sunDirection: { value: new THREE.Vector3(-0.72, 0.95, -0.62).normalize() },
    ambient: { value: new THREE.Color(0.44, 0.45, 0.5) },
    sunColor: { value: new THREE.Color(0.82, 0.76, 0.65) },
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
  }
  const varyings = `
    varying vec3 tint;
    varying vec3 world;
    varying vec3 side;
    varying vec2 coord;
    #include <fog_pars_vertex>
  `
  const walls = new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...uniforms, signs: { value: shopAtlas() } },
    vertexShader:
      varyings +
      `
      flat varying vec3 size;
      flat varying vec3 style;
      #ifndef USE_INSTANCING
        attribute vec4 slab;
        attribute vec3 paint;
      #endif
      void main(){
        #ifdef USE_INSTANCING
        size = vec3(length(instanceMatrix[0].xyz),instanceMatrix[1].y,length(instanceMatrix[2].xyz));
        float seed = fract(dot(instanceMatrix[3].xz, vec2(.29331,.41527)));
        float pitch = size.y < 25. && seed<.52 ? min(3.2,size.x*.15) : 0.;
        vec3 pos = position;
        style = vec3(seed,pitch,0.);
        side = normalize(mat3(instanceMatrix) * normal);
        tint = instanceColor;
        coord = uv;
        if(position.y>3.){
          style.z=2.;
          pos.xz *= 1.+.68/size.xz;
          pos.y = (8.61 + (position.y-3.75)*.21)/size.y;
        }else if(position.y>1.2){
          // Rooftop service rooms on terraces and masonry chimneys on tiled roofs.
          style.z=1.;
          pos.xz *= pitch>0. ? vec2(.075,.07) : vec2(.27,.23);
          pos.xz += vec2((seed-.5)*.36,.21);
          pos.y = 1.+(pitch*.71 + (position.y-1.62)*(1.3+seed*2.1))/size.y;
        }else{
          pos.y += position.y*pitch * (1.-abs(position.x)*2.)/size.y;
          if(abs(normal.y)<.5) coord.y=pos.y;
          else coord.y=1.-coord.y;
        }
        if(abs(normal.x)>.5) size.x = size.z;
        world = (instanceMatrix * vec4(pos,1.)).xyz;
        #else
        size = vec3(slab.xy,0.);
        style = vec3(slab.z,0.,slab.w);
        side = normal;
        tint = paint;
        coord = uv;
        world = position;
        #endif
        ` +
      vertexProjection,
    fragmentShader:
      common +
      `
      flat varying vec3 size;
      flat varying vec3 style;
      uniform sampler2D signs;

      // Antialias the repeated grid until each window is smaller than a pixel.
      float pane(vec2 q, vec2 extent, vec2 aa) {
        vec2 edge = 1.-smoothstep(extent-aa,extent+aa,q);
        return edge.x*edge.y;
      }
      void main(){
        vec3 color;
        float seed=style.x;
        vec3 illumination=light(side);
        if(style.z<-.5){
          // The roof coordinates are shared by all sections of one parcel.
          // Terrace stone, ribbed clay tile and standing seams follow the block.
          vec2 p = mat2(.924,-.382,.382,.924)*coord;
          vec2 slab = p/vec2(2.4,1.2);
          vec2 f = abs(fract(slab)-.5);
          float grout = smoothstep(.47,.5,max(f.x,f.y))*(1.-smoothstep(.05,.31,fwidth(slab.y)));
          vec3 concrete = mix(vec3(.26,.24,.22),vec3(.61,.56,.49),seed);
          color = concrete*(.9+.16*hash(floor(slab))-.21*grout);
          if(size.y<24. && seed<.48){
            color=mix(vec3(.35,.092,.049),vec3(.69,.27,.135),seed*2.);
            color*=.87+.13*cos(p.x*28.)*(1.-smoothstep(.04,.23,fwidth(p.x)));
          }else if(seed>.82){
            color=mix(vec3(.26,.31,.35),vec3(.59,.64,.67),fract(seed*30.));
            color*=1.-.26*step(.935,fract(p.y*1.24))*(1.-smoothstep(.06,.48,fwidth(p.y)));
          }
          color*=illumination;
        }else if (style.z>1.5){
          color = mix(vec3(.66,.60,.49),tint,.27)*illumination*(.89+.11*side.y);
        }else if (style.z>.5){
          color = mix(vec3(.60,.55,.48),tint,.48) * illumination;
          if(side.y<.5) {
            color *= .64+.36*coord.y;
            if(style.y==0. && abs(coord.x-.5)<.33 && abs(coord.y-.5)<.28){
              color*=.35+.33*smoothstep(.08,.16,fract(coord.y*12.));
            }
          }
        } else if(side.y>.5){
          vec2 p = coord*size.xz;
          vec2 rim = min(p,size.xz-p);
          float trim = min(rim.x,rim.y);
          if(style.y>0.){
            vec3 slope = normalize(cross(dFdx(world),dFdy(world)));
            color = mix(vec3(.43,.091,.043),vec3(.76,.316,.143),seed*1.8)*light(slope);
            float tile = .65+ .35*smoothstep(.03,.35,fract(p.y*3.1));
            color *= mix(tile,1.,smoothstep(.1,.55,fwidth(p.y)*3.1));
            color *= 1.-.19*(1.-smoothstep(.08,.23,abs(p.x-size.x*.5)));
          }else {
            vec3 concrete = mix(vec3(.34,.32,.30),vec3(.76,.705,.60),seed);
            color = concrete * illumination;
            color *= .70+.30*smoothstep(.15,1.7,trim);
            if(trim<.35) color = vec3(.82,.76,.69)*illumination;
            vec2 panel = abs(p-size.xz*vec2(.66,.33));
            if (seed>.69 && panel.x<3. && panel.y<1.55){
              color = vec3(.075,.15,.20)*illumination;
              if(fract(p.x*.9)<.04 || fract(p.y)<.04) color*=1.9;
            }
            vec2 offset = p-size.xz*(vec2((seed-.5)*.36,.21)+.5);
            vec2 shadow = abs(offset+sunDirection.xz*1.1)-size.xz*vec2(.135,.115);
            color *= .5+.5*smoothstep(-.25,1.5,max(shadow.x,shadow.y));
          }
        }else{
          float height = size.y-5.;
          float y = coord.y*size.y-5.;
          float x = coord.x*size.x;
          bool office=height>36. && seed>.36;
          bool shop=seed>.31 && y<3.65 && size.x>4.7;
          float bays = max(1.,floor(size.x/(shop?7.5:office?2.65:3.8)));
          vec2 grid=vec2(coord.x*bays,y/3.65);
          vec2 cell = floor(grid);
          vec2 uv = fract(grid);
          vec2 q = abs(uv-.5);
          vec2 aa=clamp(.52*fwidth(grid),vec2(.003),vec2(.25));
          float farFade=smoothstep(.2,.7,fwidth(grid.y));
          float room=hash(cell+seed*41.+floor(side.xz*5.+.5));
          vec2 opening = shop ? vec2(.435,.348) : office ? vec2(.472,.39) :
            vec2(.27+.096*seed, .264+.045*seed);
          float window = pane(q,opening,aa);
          float frame = max(0.,pane(q,opening+.032,aa)-window);
          if(size.x<1.68){window=0.;frame=0.;}
          if(y<.11 || (cell.y+1.)*3.65>height+.3 || (!shop && cell.x==0. && cell.y==0.)){
            window=0.;frame=0.;
          }
          vec3 wall = tint;
          if(seed<.68 && vFogDepth<145.){
            vec2 brick = vec2(x/.31,y/.125);
            brick.x += mod(floor(brick.y),2.)*.5;
            float mortar = max(step(.955,fract(brick.x)),step(.923,fract(brick.y)));
            float surface = .91+.17*hash(floor(brick))+.23*mortar;
            wall *= mix(surface,1.,smoothstep(.18,.85,fwidth(brick.y)));
          }
          if (seed>.66 && uv.y>.89 && y>0.) wall *= .68;
          if(height>16. && y>4.){
            // Brick piers alternate with inset balconies in residential towers.
            float rib=smoothstep(.418,.47,q.x);
            if(office){
              wall*=.8+.3*rib;
              if (uv.y<.12)wall*=.52;
            }else{
              wall*=1.-.22*rib+.13*step(.47,q.x);
              if(uv.y>.88 && seed<.46)wall=mix(wall,vec3(.64,.56,.48),.7);
            }
          }
          if (abs(height-y)<.31) wall=mix(wall,vec3(.76,.70,.61),.72);
          wall *= illumination * (.59+.41*smoothstep(-1.,min(height,17.),y));
          vec3 view = normalize(cameraPosition-world);
          float along = dot(view,vec3(side.z,0.,-side.x));
          float facing=max(.12,dot(view,side));
          // Parallax of the inner opening and reflected sky on the outer glass.
          vec2 inset = uv-.5+vec2(along,view.y)*.047/facing;
          float recess = pane(abs(inset),opening,aa);
          float sky = smoothstep(-.24,.63,-view.y+.2*uv.y);
          vec3 glass = mix(vec3(.034,.076,.092),vec3(.19,.38,.51),sky);
          glass *= (.68+.48*room) * (ambient*1.3+.3*sunColor);
          float edge = max(0.,1.-facing);
          glass += vec3(.07,.12,.16)*edge*edge*(1.-night);
          float lit = smoothstep(.57,.61,room)*night;
          if(shop) lit=(.4+.6*room)*night;
          vec3 interior=mix(vec3(1.,.45,.16),vec3(1.,.88,.62),fract(room*7.));
          glass += lit*interior*(.6+.53*uv.y);
          glass *= .38+.62*recess;
          if(vFogDepth<330.){
            vec2 inside=uv-vec2(along,view.y)*.18/facing;
            float blind = 1.-smoothstep(.0,.03,abs(inside.y-.69));
            glass *= .83+.17*smoothstep(.11,.46,uv.y)-.18*blind;
            if (room<.23 && !shop) {
              float slats=.73+.27*smoothstep(.1,.44,fract(inside.y*21.));
              glass=mix(glass,vec3(.46,.415,.35)*illumination*slats,step(.56,inside.y)*.79);
            }
            float mullion=smoothstep(.007,.014+aa.x,q.x);
            if(shop){
              mullion=min(mullion,smoothstep(.003,.008+aa.x,abs(q.x-.24)));
              glass*=.73+.27*step(.035,abs(inside.y-.31));
            }
            glass*=mix(.21,1.,mullion);
            if(abs(uv.y-.63)<.012 && !office) glass*=.45;
          }
          float openingCoverage=size.x<1.68?0.:office?.63:.32;
          window=mix(window,openingCoverage,farFade);
          color=mix(wall,glass,window);
          color=mix(color,vec3(.24,.23,.21)*illumination,frame*(1.-farFade));
          if(y<2.72 && size.x>2.8 && vFogDepth<155. && (shop || cell.x==0.)){
            // Metal framed entrances, with a recessed door, kick plate and pull.
            float door=uv.x*size.x/bays-(shop?1.5:size.x*.5/bays);
            if(abs(door)<.93){
              vec3 metal=vec3(.14,.13,.125)*illumination;
              color=metal;
              if(abs(door)<.81 && y>.26 && y<2.46){
                color=shop?glass*.77:mix(tint*.35,vec3(.075,.042,.02),.65)*illumination;
                if(abs(door-.56)<.039 && abs(y-1.24)<.36) color=vec3(.85,.78,.57)*illumination;
              }
              if(y<.14)color=vec3(.46,.43,.39)*illumination;
            }
          }
          if (y>2.72 && shop && vFogDepth<200.){
            float choice = floor(hash(vec2(cell.x,seed))*8.);
            vec3 sign = choice<2. ? vec3(.46,.075,.035) : choice<4. ? vec3(.024,.19,.15) :
                        choice<6. ? vec3(.04,.12,.26) : vec3(.45,.235,.03);
            float ink=texture2D(signs,vec2(uv.x,1.-(choice+1.-(y-2.72)/.93)/8.)).a;
            color = mix(sign,vec3(1.,.93,.80),ink) * (illumination+.58*night);
            if(y>3.52 || y<2.79) color*=.36;
          }
          if(y<.07) color = wall*.59;
          if(y<3.6)color*=.70+.30*smoothstep(.0,.65,3.6-y);
        }
    ` +
      finish,
  })

  const foliage = new THREE.ShaderMaterial({
    fog: true,
    uniforms,
    vertexShader:
      varyings +
      `
      void main(){
        world = (instanceMatrix * vec4(position,1.)).xyz;
        tint=instanceColor;
        coord=vec2(uv.x,position.y);
        side=normalize(mat3(instanceMatrix)*normal);
        ` +
      vertexProjection,
    fragmentShader:
      common +
      `
      void main(){
        vec3 n=normalize(side);
        vec3 color=vec3(.19,.106,.066)*light(n);
        if(coord.x>=0.){
          float facing=max(0.,dot(n,sunDirection)*.78+.22);
          color=tint*(ambient+sunColor*facing)*(.53+.52*smoothstep(.7,2.1,coord.y));
          color+=vec3(.088,.095,.008)*sunColor*max(n.y,0.)*facing;
          if(vFogDepth<160.){
            vec3 leaf=world*6.3;
            float fleck=hash(floor(leaf.xy)+floor(leaf.z)*1.73);
            float tuft=hash(floor(leaf.yz*.23)+floor(leaf.x*.23)*5.1);
            float detail=1.-smoothstep(45.,160.,vFogDepth);
            float rim=dot(n,normalize(cameraPosition-world));
            if(rim<(fleck-.31)*.39*detail)discard;
            color*=mix(1.,.68+.32*fleck+.32*tuft,detail);
          }
        }
    ` +
      finish,
  })

  function landmark(heights: Uint8Array, width: number, depth: number, church: boolean, colpatria = false) {
    // Reuse the plaza collision raster for contact shade on steps and paving.
    const heightMap = new THREE.DataTexture(heights, width, depth, THREE.RedFormat)
    heightMap.minFilter = heightMap.magFilter = THREE.LinearFilter
    heightMap.needsUpdate = true
    return new THREE.ShaderMaterial({
      fog: true,
      uniforms: {
        ...uniforms,
        church: { value: church },
        colpatria: { value: colpatria },
        heightMap: { value: heightMap },
        texel: { value: new THREE.Vector2(1 / width, 1 / depth) },
      },
      vertexColors: true,
      vertexShader:
        varyings +
        `
      uniform vec3 sunDirection;
      varying vec3 localPos;
      varying vec2 localSun;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        side=normalize(mat3(modelMatrix)*normal);
        tint=color;
        localPos=position;
        localSun=vec2(dot(sunDirection,normalize(modelMatrix[0].xyz)),
                      dot(sunDirection,normalize(modelMatrix[2].xyz)));
        coord=abs(normal.y)>.72?position.xz:(abs(normal.x)>.7?position.zy:position.xy);
      ` +
        vertexProjection,
      fragmentShader:
        common +
        `
      varying vec3 localPos;
      varying vec2 localSun;
      uniform sampler2D heightMap;
      uniform vec2 texel;
      uniform bool church;
      uniform bool colpatria;

      // Stagger courses of stone, with a dark joint and a bevel along each edge.
      float masonry(vec2 p, vec2 span, float joint) {
        vec2 cell=p/span;
        vec2 aa=max(vec2(.001),fwidth(p));
        cell.x+=.5*mod(floor(cell.y),2.);
        vec2 delta=min(fract(cell),1.-fract(cell))*span;
        vec2 gap=1.-smoothstep(vec2(joint)-aa,vec2(joint)+aa,delta);
        vec2 lip=1.-smoothstep(vec2(joint*2.2)-aa,vec2(joint*2.2)+aa,delta);
        float grain=hash(floor(cell));
        float slab=.91+.18*grain-.52*max(gap.x,gap.y)+.12*max(lip.x,lip.y);
        return mix(slab,1.,smoothstep(.17,.72,max(aa.x/span.x,aa.y/span.y)));
      }

      float raised(vec2 shift,float above){
        float height=texture2D(heightMap,.5+(localPos.xz+shift)*texel).r*25.5;
        return smoothstep(.15,1.85,height-localPos.y-above);
      }
      void main(){
        vec3 color=tint*light(normalize(side));
        float height=localPos.y;
        float wash=.18+.4*max(0.,1.-height/65.);
        color+=night*tint*wash*vec3(1.,.68,.38);
        float detail=1.-smoothstep(95.,310.,vFogDepth);
        bool grass=tint.g>tint.r*1.21 && tint.g>tint.b*1.27;
        bool wood=tint.r<.24 && tint.r>tint.g*1.9 && tint.g>tint.b;
        bool glazing=abs(side.y)<.3 && tint.b>tint.r*1.2 && tint.b>tint.g*.96;
        if(glazing && height>1.){
          vec2 panels=coord/vec2(2.22,3.52);
          float panel=hash(floor(panels));
          vec2 glass=abs(fract(panels)-.5);
          float frame=smoothstep(.456,.493,max(glass.x,glass.y));
          float sky=smoothstep(-.03,.62,normalize(world-cameraPosition).y);
          color*=.69+panel*.32+sky*.53;
          float glow=church?.51+.29*panel:step(.54,panel);
          color+=night*(1.-frame)*glow*vec3(.84,.48,.20);
          color*=1.-.53*frame*detail;
        }else if(detail>0.){
          float grain=hash(floor(coord*29.))-.5;
          float textureScale=1.;
          if(grass){
            textureScale=.88+.23*hash(floor(coord*2.7))+.27*grain;
          }else if (wood){
            float plank=fract(coord.x*3.3);
            float brace=abs(fract(coord.y/1.85)-.5);
            textureScale=.82+.19*hash(vec2(floor(coord.x*3.3),0.))+.13*grain;
            textureScale*=.49+.51*smoothstep(.0,.043,min(plank,1.-plank));
            if(brace<.041) textureScale*=.61;
          }else if(side.y>.92 && height<9. && tint.r>tint.b){
            textureScale=masonry(coord,vec2(1.15,.77),.014)+.095*grain;
          }else if (tint.r>tint.b*1.05){
            bool tile=tint.r>tint.g*2.5;
            textureScale=mix(1.,masonry(coord,tile?vec2(.42,.17):vec2(.89,.38),.012),tile?.86:.43);
            textureScale+=.092*grain;
          }
          color*=mix(1.,textureScale,detail);
        }
        if(colpatria && height>30. && height<192. && abs(side.y)<.15 && tint.r>.42){
          vec3 leds = height>111.?vec3(1.,.64,.055):height>70.?vec3(.042,.22,1.):vec3(.94,.035,.046);
          color=mix(color,leds*(.63+.14*cos(height*1.62)),night);
        }
        if(side.y>.92 && height<10. && vFogDepth<600.){
          float occlusion=raised(vec2(1.45,0.),0.)+raised(vec2(-1.45,0.),0.)+
                          raised(vec2(0.,1.45),0.)+raised(vec2(0.,-1.45),0.);
          float shade=0.;
          for(int i=1;i<=5;i++){
            float t=float(i*i)*.86;
            shade=max(shade,raised(localSun*t,sunDirection.y*t));
          }
          color*=1.-min(.31,occlusion*.135)-.34*shade*(1.-night);
        }else if(abs(side.y)<.6){
          color*=.63+.37*smoothstep(.14,4.2,height);
          if(height<1.63 && !wood && !glazing)color*=.82;
        }
    ` +
        finish,
    })
  }
  function update(light: CityLight) {
    uniforms.night.value = light.night
    uniforms.sunDirection.value.copy(light.sunDirection)
    uniforms.sunColor.value.copy(light.sunColor)
    uniforms.ambient.value.copy(light.ambient)
  }
  return { walls, foliage, landmark, update }
}

// Project nearby footprints along the sun direction in one pass. Draping a
// small patch over the terrain avoids a second scene render for shadow maps.
export function contactShadows(
  scene: THREE.Scene,
  ground: (x: number, z: number) => number,
  batches: { x: number; z: number; tileSize: number; isTree: boolean; mesh: THREE.InstancedMesh }[],
) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { range: { value: 0 }, night: { value: 0 } },
    vertexShader: `
      attribute vec4 shape;
      varying vec2 local;
      varying vec4 profile;
      varying vec2 world;
      void main(){
        local=uv;
        profile=shape;
        world=position.xz;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform float range;
      uniform float night;
      varying vec2 local;
      varying vec4 profile;
      varying vec2 world;
      void main(){
        vec2 extent=profile.xy;
        vec2 offset=profile.zw;
        float contact,projected;
        if(extent.x<0.){
          contact=1.-smoothstep(.2,1.8,length(local));
          float d=length((local-offset)/extent);
          projected=.87*(1.-smoothstep(.51,1.18,d));
        }else{
          contact=1.-smoothstep(.1,2.7,length(max(abs(local)-extent,0.)));
          // The projected outline is bounded by the four extended edges
          // and two more parallel to the direction of projection.
          vec2 p=local-.5*offset;
          vec2 edge=abs(p)-extent-.5*abs(offset);
          vec2 n=vec2(-offset.y,offset.x)/max(.0001,length(offset));
          float diagonal=abs(dot(p,n))-dot(extent,abs(n));
          projected=1.-smoothstep(-.45,1.55,max(diagonal,max(edge.x,edge.y)));
        }
        float alpha=.19*contact+.295*projected*(1.-night);
        alpha*=1.-smoothstep(.49,.77,distance(cameraPosition.xz,world)/range);
        gl_FragColor=vec4(.035,.055,.087,alpha);
      }
    `,
  })
  const patch = new THREE.Mesh(new THREE.BufferGeometry(), material)
  scene.add(patch)
  let lastX = Infinity,
    lastZ = Infinity
  const lastSun = new THREE.Vector3()
  return function update(x: number, z: number, light: CityLight, street: boolean) {
    const radius = street ? 225 : 720
    material.uniforms.night.value = light.night
    const sun = light.sunDirection
    if (
      (x - lastX) ** 2 + (z - lastZ) ** 2 < (radius * 0.16) ** 2 &&
      lastSun.distanceToSquared(sun) < 0.003 &&
      radius === material.uniforms.range.value
    )
      return
    material.uniforms.range.value = radius
    lastX = x
    lastZ = z
    lastSun.copy(sun)
    const positions: number[] = [],
      coords: number[] = [],
      shapes: number[] = [],
      indices: number[] = []
    for (const batch of batches) {
      if (Math.max(Math.abs(batch.x - x), Math.abs(batch.z - z)) > radius + batch.tileSize * 0.5 + 24)
        continue
      const data = batch.mesh.instanceMatrix.array
      const tree = batch.isTree
      for (let i = 0; i < batch.mesh.count * 16; i += 16) {
        const ox = data[i + 12],
          oz = data[i + 14]
        if ((ox - x) ** 2 + (oz - z) ** 2 > radius * radius) continue
        const w = Math.sqrt(data[i] * data[i] + data[i + 2] * data[i + 2])
        const c = data[i] / w,
          s = data[i + 2] / w
        const a = tree ? w : w * 0.5,
          b = tree ? w * 0.93 : Math.sqrt(data[i + 8] ** 2 + data[i + 10] ** 2) * 0.5
        const height = tree ? w * 1.4 : data[i + 5] - 5
        const reach = Math.min(tree ? 12 : 27, height / Math.max(0.35, sun.y))
        const du = -reach * (sun.x * c + sun.z * s),
          dv = -reach * (sun.z * c - sun.x * s)
        const nx = street ? Math.min(6, Math.ceil((2 * a + Math.abs(du)) / 9)) : 1
        const nz = street ? Math.min(6, Math.ceil((2 * b + Math.abs(dv)) / 9)) : 1
        for (let j = 0; j <= nz; j++)
          for (let k = 0; k <= nx; k++) {
            const u = du * 0.5 + (a + 3 + 0.5 * Math.abs(du)) * ((2 * k) / nx - 1)
            const v = dv * 0.5 + (b + 3 + 0.5 * Math.abs(dv)) * ((2 * j) / nz - 1)
            const px = ox + u * c - v * s,
              pz = oz + u * s + v * c
            const index = positions.length / 3
            positions.push(px, ground(px, pz) + 0.146, pz)
            coords.push(u, v)
            shapes.push(tree ? -a : a, b, du, dv)
            if (j && k) indices.push(index - nx - 2, index - 1, index, index - nx - 2, index, index - nx - 1)
          }
      }
    }
    patch.geometry.dispose()
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(coords, 2))
    geometry.setAttribute('shape', new THREE.Float32BufferAttribute(shapes, 4))
    geometry.setIndex(indices)
    patch.geometry = geometry
    patch.visible = indices.length > 0
  }
}
