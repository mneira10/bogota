import { paintCalle93A } from './calle93a.ts'
import { parkSigns } from './parkFacades.ts'
import { aerialShader } from './district.ts'
import { landscapeNoise } from './sky.ts'
import { streetShade, streetLight } from './shadows.ts'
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
export function shopAtlas() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 2048
  const ctx = canvas.getContext('2d')!
  ctx.font = 'bold 40px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = 'white'
  const names = [
    'PANADERÍA',
    'CAFÉ',
    'MERCADO',
    'DROGUERÍA',
    'LIBRERÍA',
    'BICICLETAS',
    'FRUTERÍA',
    'FLORES',
    'BISTRÓ',
    'PARRILLA',
    'PASTA FRESCA',
    'CAFÉ DE ORIGEN',
    'TAPAS',
    'TRATTORIA',
    'CERVECERÍA',
    'COCINA ANDINA',
  ]
  names.forEach((name, i) => ctx.fillText(name, 256, i * 64 + 47))
  parkSigns.forEach((name, i) => {
    ctx.font = i === 3 ? 'italic bold 48px serif' : 'bold 40px sans-serif'
    ctx.fillText(name, 256, (i + 16) * 64 + 47, 478)
  })
  paintCalle93A(ctx)
  const atlas = new THREE.CanvasTexture(canvas)
  atlas.anisotropy = 4
  return atlas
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
  ${streetShade}
  #include <logdepthbuf_pars_fragment>
  #include <fog_pars_fragment>
  #ifndef USE_FOG
    #define vFogDepth length(cameraPosition-world)
  #endif
  uniform sampler2D grain;
  uniform bool hasMaterials;
  uniform sampler2D masonryPhoto;
  uniform sampler2D plasterPhoto;
  uniform sampler2D lawnPhoto;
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
    #include <logdepthbuf_fragment>
    color *= 1.-streetShadow(world,normalize(side))*vec3(.52,.48,.38);
    gl_FragColor = vec4(color,1.);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`
const vertexProjection = `
    vec4 mvPosition = viewMatrix * vec4(world,1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <logdepthbuf_vertex>
    #include <fog_vertex>
  }
`

export function materials(district?: Record<string, THREE.IUniform>) {
  const uniforms = {
    ...streetLight,
    ...district,
    grain: { value: landscapeNoise() },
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
    #include <common>
    #include <logdepthbuf_pars_vertex>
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
        // The exterior ring runs from right to left as seen from the sidewalk.
        coord = slab.w<-.5 ? uv : vec2(1.-uv.x,uv.y);
        world = position;
        #endif
        ` +
      vertexProjection,
    fragmentShader:
      common +
      `
      flat varying vec3 size;
      flat varying vec3 style;
      ${aerialShader}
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
        if(style.z == -3.){
          vec3 panel = sRGBTransferEOTF(texture2D(signs,coord)).rgb;
          // The painted palms stay dark. Only the two fascias are backlit.
          float signLight = float(coord.y<.0625 || coord.y>.23);
          color=panel*(illumination+.65*night*signLight);
        }else if(style.z<-.5){
          // The roof coordinates are shared by all sections of one parcel.
          // Terrace stone, ribbed clay tile and standing seams follow the block.
          vec2 p = style.z < -1.5 ? coord : mat2(.924,-.382,.382,.924)*coord;
          if(style.z < -1.5) illumination=light(normalize(cross(dFdx(world),dFdy(world))));
          vec2 slab = p/vec2(2.4,1.2);
          vec2 f = abs(fract(slab)-.5);
          float grout = smoothstep(.47,.5,max(f.x,f.y))*(1.-smoothstep(.05,.31,fwidth(slab.y)));
          vec3 concrete = mix(vec3(.26,.24,.22),vec3(.61,.56,.49),seed);
          color = concrete*(.9+.16*hash(floor(slab))-.21*grout);
          if(size.y<24. && seed<.48){
            color=mix(vec3(.35,.092,.049),vec3(.69,.27,.135),seed*2.);
            vec2 tile=p*vec2(4.8,3.2);
            float groove=.72+.18*cos(tile.x*6.283)+.10*fract(tile.y);
            color*=mix(groove, .82, smoothstep(.09,.69,max(fwidth(tile.x),fwidth(tile.y))));
          }else if(seed>.82){
            color=mix(vec3(.26,.31,.35),vec3(.59,.64,.67),fract(seed*30.));
            color*=1.-.26*step(.935,fract(p.y*1.24))*(1.-smoothstep(.06,.48,fwidth(p.y)));
          }
          color=districtPhoto(color,world.xz,.91);
          color*=(.84+.23*texture2D(grain,p*.055).r)*illumination;
        }else if (style.z==2.){
          color = mix(vec3(.66,.60,.49),tint,.27)*illumination*(.89+.11*side.y);
        }else if (style.z==1.){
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
          bool surveyed=style.z>=3.;
          float profile=floor(style.z/100.);
          float business=mod(floor(style.z/10.),10.);
          float useCode=mod(style.z,10.);
          bool party=useCode==9.;
          bool doorFace=!surveyed || business>0.;
          bool office=surveyed?useCode==6.:height>36. && seed>.36;
          bool dining=business==5.;
          bool shop=(surveyed ? dining || business==4. : seed>.31) && y<3.65 && size.x>4.7;
          bool colonial=surveyed && world.x>7000. && height<18.;
          float bays = max(1.,floor(size.x/(shop?7.5:office?2.65:3.8)));
          vec2 grid=vec2(coord.x*bays,y/3.65);
          vec2 cell = floor(grid);
          vec2 uv = fract(grid);
          vec2 q = abs(uv-.5);
          vec2 aa=clamp(.52*fwidth(grid),vec2(.003),vec2(.25));
          float farFade=smoothstep(.2,.7,fwidth(grid.y));
          float room=hash(cell+seed*41.+floor(side.xz*5.+.5));
          vec2 opening = shop ? vec2(.435,.348) : office ? vec2(.472,.39) :
            vec2(.22+.125*seed, .241+.063*seed);
          float window = pane(q,opening,aa);
          float frame = max(0.,pane(q,opening+.032,aa)-window);
          if(size.x<1.68){window=0.;frame=0.;}
          if(y<.11 || (cell.y+1.)*3.65>height+.3 || (!shop && cell.x==0. && cell.y==0.)){
            window=0.;frame=0.;
          }
          vec3 wall = tint;
          if(vFogDepth<265.){
            vec4 wear=texture2D(grain,vec2(x,y)*vec2(.13,.036));
            float streak=wear.r*.18+wear.g*.14+wear.b*.064;
            wall*=.784+streak+.037*hash(vec2(cell.y,seed));
            float sill = smoothstep(opening.x+.05,opening.x+.076,q.x);
            if(uv.y<.5-opening.y && !shop && !office)
              wall*=1.-(1.-sill)*.38*smoothstep(.04,.5-opening.y,uv.y);
            if(seed>.68){
              float seam=1.-smoothstep(.006,.025+aa.x,abs(q.x-.488));
              wall*=1.-.35*seam;
            }
          }
          if(surveyed && hasMaterials && vFogDepth<240.){
            float detail=1.-smoothstep(135.,240.,vFogDepth);
            vec2 point=vec2(x,y)+vec2(seed*13.,0.);
            vec3 plaster=texture2D(plasterPhoto,point*.32).rgb;
            if(colonial || office || (seed>.82 && !party)){
              wall*=mix(vec3(1.),.42+plaster*.94,detail);
              if(colonial){
                vec3 plinth=seed<.37?vec3(.044,.103,.074):seed<.75?vec3(.28,.072,.035):vec3(.056,.11,.16);
                if(y<.73)wall=plinth*(.63+plaster*.75);
                if(y>height-.32)wall=vec3(.17,.075,.037);
              }else if(office){
                float seam=step(.986,fract(point.x*.72));
                wall*=1.-.38*seam*detail;
              }
            }else {
              vec3 masonry=texture2D(masonryPhoto,point/3.4).rgb;
              wall=mix(wall, masonry*(.52+1.42*wall)*vec3(1.25,1.08,1.),detail*.94);
            }
          }else if(seed<.68 && vFogDepth<145.){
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
          vec2 inset = uv-.5-vec2(along,view.y)*.047/facing;
          float recess = pane(abs(inset),opening,aa);
          float sky = smoothstep(-.24,.63,-view.y+.2*uv.y);
          vec3 glass = mix(vec3(.034,.076,.092),vec3(.19,.38,.51),sky);
          glass *= (.68+.48*room) * (ambient*1.3+.3*sunColor);
          float edge = max(0.,1.-facing);
          glass += vec3(.07,.12,.16)*edge*edge*(1.-night);
          float lit = smoothstep(.61,.66,room)*night;
          if(shop) lit=dining ? .18+.74*night : (.21+.58*room)*night;
          vec3 interior=mix(vec3(1.,.45,.16),vec3(1.,.88,.62),fract(room*7.));
          glass += lit*interior*(.24+.57*uv.y);
          glass *= .38+.62*recess;
          if(vFogDepth<260. && window>.002){
            // Ray from the pane to the first interior wall. Each bay has
            // its own depth, curtain position, ceiling light and floor.
            vec2 slope=-vec2(along,view.y)/facing;
            vec2 reach=(.498-sign(slope)*(uv-.5))/max(abs(slope),vec2(.001));
            float back=.47+.29*room;
            float depth=min(back,min(reach.x,reach.y));
            vec2 hit=uv+slope*depth;
            float inner=depth==back?.76:reach.x<reach.y?.56:hit.y>.5?.96:.28;
            float cornice=1.-smoothstep(.014,.034,min(hit.y,1.-hit.y));
            inner*=.89+.11*depth-.12*cornice;
            // Horizontal partitions, warm lamps and partly drawn curtains.
            if(hit.y>.98 && depth>.12){
              float lamp=length(vec2(hit.x-.5,depth-.34)*vec2(1.,1.9));
              inner+=lit*1.4*(1.-smoothstep(.042,.094,lamp));
            }
            if(depth==back && room>.46 && hit.y<.4)inner*=.37;
            if(surveyed && shop){
              float shelf=smoothstep(.43,.46,abs(fract(hit.y*4.)-.5));
              float goods=hash(floor(hit*vec2(24.,4.)));
              if(hit.y<.53)glass+=vec3(.14,.096,.068)*goods*(1.-.85*shelf);
            }
            vec2 curtain=uv+slope*.07;
            if(!office && !shop && room>.28 && abs(curtain.x-.5)>.13+fract(room*11.)*.23){
              inner=.51+.13*cos(curtain.x*103.)*(1.-smoothstep(.012,.042,aa.x));
              glass=mix(glass,vec3(.47,.39,.3)*(illumination+lit*.87),.57);
            }
            glass*=inner;
            if (room<.23 && !shop) {
              float slats=.72+.28*smoothstep(.1,.44,fract(curtain.y*21.));
              glass=mix(glass,vec3(.46,.415,.35)*illumination*slats,step(.56,curtain.y)*.79);
            }
            vec3 reflected=reflect(-view,side);
            vec2 ray=reflected.xz*(1.8-reflected.y);
            float clouds=texture2D(grain,ray*.24).r;
            float horizon=smoothstep(.06,.46,reflected.y+.15*clouds);
            vec3 reflection=mix(vec3(.06,.075,.08),vec3(.20,.36,.51)+clouds*.31,horizon);
            if(surveyed){
              if(office) reflection*=mix(vec3(.86,1.,1.19),vec3(1.2,1.05,.88),seed);
              // Vary reflected skyline, floor slabs and recessed office blinds.
              float tower=hash(floor(ray*vec2(8.,7.)));
              float silhouette=1.-smoothstep(.02,.052,reflected.y-.34*tower);
              reflection=mix(reflection,vec3(.044,.075,.082)+.075*tower,silhouette*.76);
              if(office && !shop){
                float blind=step(.53,room)*step(.43+room*.46,hit.y);
                glass=mix(glass,vec3(.36,.4,.37)*(.85+.12*cos(hit.y*171.))*illumination,blind*.87);
              }
              if(dining && shop){
                vec2 pendant=vec2(fract(hit.x*3.)-.5,hit.y-.7);
                glass+=vec3(.95,.47,.13)*exp(-dot(pendant,pendant)*98.)*(.4+.55*night);
              }
            }
            glass=mix(glass,reflection*(.92-.86*night),(surveyed && office?.37:.12)+.39*edge*edge);
            float mullion=smoothstep(.006,.011+aa.x,q.x);
            if(shop || room<.33)
              mullion=min(mullion,smoothstep(.003,.008+aa.x,abs(q.x-.24)));
            glass*=mix(.19,1.,mullion);
            if(abs(uv.y-.67)<.012 && !office)glass*=.45;
          }
          float openingCoverage=size.x<1.68?0.:office?.63:.32;
          window=mix(window,openingCoverage,farFade);
          color=mix(wall,glass,window);
          vec3 trim=seed>.53?vec3(.088,.096,.101):vec3(.34,.29,.255);
          trim*=uv.y<.5?1.27:.65;
          color=mix(color,trim*illumination,frame*(1.-farFade));
          bool restaurant = profile==3. || profile==7.;
          if(restaurant){
            // The dark terrace glass looks into the dining room, with table
            // edges and chair backs on a plane behind the window mullions.
            color = y<3.15 ? glass*.69 : vec3(.036,.033,.032)*illumination;
            if(y<3.15 && vFogDepth<100.){
              vec2 roomPoint = vec2(x,y)-vec2(along,view.y)*1.2/facing;
              float seat = abs(fract(roomPoint.x/1.32)-.5);
              if (roomPoint.y<1.05 && seat<.18)
                color=mix(color,vec3(.104,.051,.028)*illumination,.64);
              if(abs(roomPoint.y-.83)<.058 && seat<.45)
                color=mix(color,vec3(.53,.34,.19)*illumination,.72);
              vec2 lamp = vec2(seat*1.32,roomPoint.y-2.38);
              color+=vec3(.93,.49,.18)*(.26+.46*night)*exp(-dot(lamp,lamp)*34.);
            }
          }
          if(!restaurant && doorFace && y<2.72 && size.x>2.8 && vFogDepth<155. && (shop || cell.x==0.)){
            // Metal framed entrances, with a recessed door, kick plate and pull.
            float door=uv.x*size.x/bays-(shop?1.5:size.x*.5/bays);
            if(abs(door)<.93){
              vec3 metal=vec3(.14,.13,.125)*illumination;
              color=metal;
              if(abs(door)<.81 && y>.26 && y<2.46){
                color=shop?glass*.77:mix(tint*.35,vec3(.075,.042,.02),.65)*illumination;
                if(abs(door-.56)<.039 && abs(y-1.24)<.36) color=vec3(.85,.78,.57)*illumination;
              }
              if(surveyed && (office || useCode==7.) && !shop && abs(door)<.85 && y<2.56){
                color=glass*.94+vec3(.027,.038,.044)+night*vec3(.25,.16,.07);
                if(abs(door)<.032 || abs(y-1.94)<.035)color=metal*.54;
                if(abs(abs(door)-.16)<.026 && abs(y-1.15)<.42)color=vec3(.62,.59,.54)*illumination;
              }
              if(y<.14)color=vec3(.46,.43,.39)*illumination;
            }
          }
          if (!restaurant && y>2.72 && shop && vFogDepth<200.){
            float choice = floor(hash(vec2(cell.x,seed))*8.);
            vec3 sign = choice<2. ? vec3(.46,.075,.035) : choice<4. ? vec3(.024,.19,.15) :
                        choice<6. ? vec3(.04,.12,.26) : vec3(.45,.235,.03);
            if(dining) {
              sign=seed<.5?vec3(.02,.065,.053):vec3(.104,.038,.02);
              choice+=8.;
            }
            float signU=uv.x;
            if(profile>0.){
              choice=15.+profile;
              signU=.5+(x-size.x*.5)/(profile==4.?6.:8.);
              sign=profile==4.?vec3(.29,.115,.078):vec3(.025,.032,.033);
            }
            float ink=texture2D(signs,vec2(signU,1.-(choice+1.-(y-2.72)/.93)/32.)).a;
            if(signU<0.||signU>1.)ink=0.;
            color = mix(sign,vec3(1.,.93,.80),ink) * (illumination+.58*night);
            if(y>3.52 || y<2.79) color*=.36;
          }
          if(party)color=wall*.84;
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

  function landmark(
    heights: Uint8Array,
    width: number,
    depth: number,
    church: boolean,
    colpatria = false,
    park = false,
  ) {
    // Reuse the plaza collision raster for contact shade on steps and paving.
    const heightMap = new THREE.DataTexture(heights, width, depth, THREE.RedFormat)
    heightMap.minFilter = heightMap.magFilter = THREE.LinearFilter
    heightMap.needsUpdate = true
    return new THREE.ShaderMaterial({
      fog: true,
      defines: park && !church ? { PARK_93: 1 } : {},
      uniforms: {
        ...uniforms,
        park: { value: park },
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
      #ifdef PARK_93
        attribute float aboveGround;
      #endif
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        side=normalize(mat3(modelMatrix)*normal);
        tint=color;
        localPos=position;
        #ifdef PARK_93
          localPos.y=aboveGround;
        #endif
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
      uniform bool park;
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
          vec4 surface=texture2D(grain,coord*.13);
          float fleck=surface.b-.5;
          float textureScale=1.;
          if(grass){
            textureScale=.73+.36*surface.r+.28*surface.g+.27*fleck;
            if(park && hasMaterials && height<1. && side.y>.92){
              vec3 blades=texture2D(lawnPhoto,world.xz*.28).rgb;
              vec3 turf = blades*vec3(.53,.86,.47)+vec3(.012,.045,.005);
              turf*=.75+.38*texture2D(grain,world.xz*.041).r;
              color=mix(color,turf*light(side),.91);
            }
            if(height>3.){
              vec4 leaves=texture2D(grain,(localPos.xy+localPos.z*.69)*.29);
              textureScale*=.54+leaves.g*.72+.44*leaves.b;
              float edge=dot(normalize(side),normalize(cameraPosition-world));
              if(edge<(leaves.b-.32)*.72*detail) discard;
            }
          }else if (wood){
            float plank=fract(coord.x*3.3);
            float brace=abs(fract(coord.y/1.85)-.5);
            textureScale=.82+.19*hash(vec2(floor(coord.x*3.3),0.))+.13*fleck;
            textureScale*=.49+.51*smoothstep(.0,.043,min(plank,1.-plank));
            if(brace<.041) textureScale*=.61;
          }else if(side.y>.92 && height<9. && tint.r>tint.b){
            textureScale=masonry(coord,vec2(1.15,.77),.014)+.095*fleck;
          }else if (tint.r>tint.b*1.05){
            bool tile=tint.r>tint.g*2.5;
            textureScale=mix(1.,masonry(coord,tile?vec2(.42,.17):vec2(.89,.38),.012),tile?.86:.43);
            textureScale+=.092*fleck;
            if(church && abs(tint.r-.597)<.007 && abs(tint.g-.314)<.01) {
              textureScale=masonry(coord,vec2(.65,.395),.015)*(.86+.26*surface.r+.19*fleck);
              color*=mix(vec3(.84,.97,1.15),vec3(1.2,.92,.74),hash(floor(coord/vec2(.65,.395))));
            }
          }
          #ifdef PARK_93
            if(height<.28 && !grass && side.y>.9 && abs(localPos.z)>32.8){
              // Small alternating concrete pavers and tactile guides on the
              // broad sidewalks along Calle 93A and Calle 93B.
              vec2 st=localPos.xz;
              float guide=abs(abs(st.y)-34.2);
              float rib=abs(fract(st.y*23.)-.5);
              textureScale=masonry(st,vec2(.22,.112),.003)+.12*fleck;
              if(guide<.19){
                color*=vec3(.43,.47,.5);
                textureScale=.72+.29*smoothstep(.1,.19,rib);
              }
            }
            if(grass && height<.46 && side.y>.9){
              float edge=abs(localPos.z);
              float shade=texture2D(grain,localPos.xz*.037).r;
              color*=mix(vec3(.63,.75,.55),vec3(.44,.6,.44),smoothstep(8.,15.,edge))*(.83+shade*.32);
            }
            if(height>.28 && height<8. && abs(side.y)<.48 && abs(tint.r-.127)<.008 && abs(tint.g-.08)<.009){
              vec2 bark=vec2(coord.x,localPos.y);
              float split=texture2D(grain,bark*vec2(1.8,.13)).r;
              color*=.44+split*.65+.27*texture2D(grain,bark*.6).g;
            }
          #endif
          if(park && church && height>6. && side.y>.58 && tint.r>tint.g*2.1){
            vec2 tiles=localPos.xz*vec2(4.5,3.2);
            float rib=cos(tiles.x*6.283);
            float grout=.71+.22*fract(tiles.y)+.12*rib;
            color*=mix(grout,.8,smoothstep(.08,.5,fwidth(tiles.x)));
            color*=.65+.48*texture2D(grain,localPos.xz*.021).r;
          }
          if(park && !grass && hasMaterials && !wood){
            vec3 patina=texture2D(plasterPhoto,coord*.25).rgb;
            color*=.55+.76*patina;
            if(side.y>.92 && height<.9) textureScale*=.81+.29*surface.g;
          }
          if(!grass)textureScale*=.90+.101*surface.g+.096*surface.r;
          color*=mix(1.,textureScale,detail);
          if((church || park) && tint.r>.99 && tint.g>.83 && tint.g<.865 && tint.b<.56)
            color+=night*vec3(1.72,1.12,.52);
        }
        if(colpatria && height>30. && height<192. && abs(side.y)<.15 && tint.r>.42){
          vec3 leds = height>111.?vec3(1.,.64,.055):height>70.?vec3(.042,.22,1.):vec3(.94,.035,.046);
          color=mix(color,leds*(.63+.14*cos(height*1.62)),night);
        }
        if(side.y>.92 && height<10. && vFogDepth<600.){
          if(park && height<1. && night>.01){
            vec2 path=church ? vec2(abs(localPos.x+7.)-3.95,mod(localPos.z+7.,14.)-7.)
                            : vec2(mod(localPos.x+81.5,23.)-11.5,abs(localPos.z)-12.5);
            color+=night*tint*vec3(.78,.49,.24)*exp(-.045*dot(path,path));
          }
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
