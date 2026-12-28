import * as THREE from 'three'
import { shopAtlas } from '../architecture.ts'
import { half, type Layout } from './district.ts'

// Work in display colors like a print palette, with a common cool shadow
// and warm highlight across painted faces, vertex colors and shop artwork.
const vertex = `
  varying vec3 p, n, tint;
  varying vec2 st;
  #ifdef BLOCK
    attribute vec4 slab;
    attribute vec3 paint;
    flat varying vec4 building;
  #endif
  #ifdef ROAD
    attribute vec4 lane;
    attribute vec2 junction;
    varying vec4 road;
  #endif
  void main(){
    vec4 world = vec4(position,1.);
    n = normal;
    tint = vec3(1.);
    #ifdef BLOCK
      tint = paint;
      building = slab;
      st = uv;
    #elif defined(ROAD)
      st = junction;
      road = lane;
      n = vec3(0.,1.,0.);
    #elif defined(USE_INSTANCING)
      world = instanceMatrix * world;
      n = normalize(mat3(instanceMatrix) * n);
      tint = instanceColor;
    #elif defined(USE_COLOR)
      tint = color.rgb;
    #endif
    p = (modelMatrix * world).xyz;
    n = mat3(modelMatrix) * n;
    gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
  }
`

const common = `
  varying vec3 p, n, tint;
  varying vec2 st;
  uniform vec3 sun;
  uniform vec2 center, axis;
  uniform highp sampler2DShadow shade;
  uniform mat4 lightView;
  uniform float texel;
  float rand(vec2 x) {
    vec3 a = fract(vec3(x.xyx)*vec3(.1031,.1030,.0973));
    a += dot(a, a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float line(float d, float width) {
    float aa = max(.001,.55*fwidth(d));
    return 1.-smoothstep(width-aa,width+aa,abs(d));
  }
  float joints(vec2 uv) {
    vec2 d = abs(fract(uv+.5)-.5);
    vec2 aa = max(fwidth(uv),.001);
    vec2 seam = (1.-smoothstep(vec2(.0),aa*.65+.018,d))*(1.-smoothstep(.04,.36,aa));
    return max(seam.x,seam.y);
  }
  float sunlight() {
    vec3 q = (lightView * vec4(p+n*.10,1.)).xyz*.5+.5;
    #ifdef USAQUEN
      q.z -= .00021;
    #else
      q.z -= .00012;
    #endif
    vec2 t = vec2(texel*.85,0.);
    return .25*(texture(shade,q+vec3(t,0.)) + texture(shade,q-vec3(t,0.))
      + texture(shade,q+vec3(t.yx,0.)) + texture(shade,q-vec3(t.yx,0.)));
  }
`

const street = `
  varying vec4 road;
  vec3 surface(vec2 uv){
    float w=road.z, x=abs(road.x), t=road.y;
    vec3 asphalt=vec3(.42,.47,.49);
    #ifdef USAQUEN
      bool plaza=w<4. && uv.x> -46. && uv.x<47. && uv.y> -44. && uv.y<43.;
      bool market=abs(uv.y-35.-(uv.x+38.)*.048)<4. && uv.x < -38. && uv.x > -217.;
      if(plaza || market){
        vec2 paver=uv*vec2(1.35,2.6);
        paver.x+=.5*mod(floor(paver.y),2.);
        return mix(vec3(.76,.565,.45),vec3(.94,.75,.59),step(w,x))*(1.-.15*joints(paver)+.055*(rand(floor(paver))-.5));
      }
    #endif
    vec3 result=asphalt;
    if(x>w){
      result=vec3(.89,.81,.68)*(1.-.11*joints(uv));
      if(x<w+.32) result=vec3(.99,.94,.8);
    } else {
      float dash=1.-smoothstep(3.7,4.,mod(t,8.));
      float centerline=line(road.x,.10);
      float edge=line(x-w+.3,.09);
      float mark=road.w>.5?dash*centerline:centerline;
      vec3 paint=road.w>.5 ? vec3(1.,.96,.84):vec3(1.,.77,.31);
      if(w>=3.3) result=mix(result,paint,mark*.87);
      result=mix(result,vec3(.94,.89,.76),edge*.85);
      if(st.y>1.45 && st.y<4.7 && x<w-.42 && w>=3.3){
        float stripe=line(fract(road.x*.84)-.5,.26);
        result=mix(result,vec3(.99,.95,.84),stripe);
      }
    }
    return mix(asphalt,result,smoothstep(.0,1.25,st.x));
  }
`

const buildings = `
  uniform sampler2D signs;
  flat varying vec4 building;
  float rect(vec2 q, vec2 size, vec2 aa){
    vec2 m = 1.-smoothstep(size-aa,size+aa,abs(q));
    return m.x*m.y;
  }
  vec3 surface(vec2 uv){
    float w=building.x, h=building.y-5., seed=fract(building.z*137.), kind=building.w;
    if(kind == -3.) return texture2D(signs,st).rgb;
    if(kind < 0.) {
      vec2 tile=uv/vec2(1.7,1.12);
      vec3 roof=mix(vec3(.78,.71,.64),vec3(.99,.94,.84),fract(seed*31.));
      if(seed>.8) roof=mix(vec3(.47,.59,.63),vec3(.74,.79,.75),fract(seed*20.));
      if(kind == -2. || (h<16. && seed<.24)){
        tile=uv*vec2(2.1,.9);
        roof=mix(vec3(.78,.33,.21),vec3(.98,.59,.36),seed*2.);
      }
      #ifdef USAQUEN
        if(kind == -2. || (h<15. && seed<.57)){
          tile=(kind == -2. ? st : uv)*vec2(2.25,1.43);
          roof=mix(vec3(.68,.27,.17),vec3(.97,.57,.35),fract(seed*3.1));
          roof+=.055*cos(6.283*tile.x)*(1.-smoothstep(.12,.65,fwidth(tile.x)));
        }
      #endif
      return roof*(1.-.14*joints(tile)+.055*(rand(floor(tile))-.5));
    }
    float y=st.y*building.y-5., x=(1.-st.x)*w;
    float profile=floor(kind/100.), business=mod(floor(kind/10.),10.);
    bool shop=(business==5. || business==4.) && y<3.65;
    bool office=mod(kind,10.)==6. || (kind==0. && seed>.67);
    float bays=max(1.,floor(w/(shop?4.2:office?2.65:3.55)));
    vec2 grid=vec2((1.-st.x)*bays,y/3.65);
    vec2 aa=clamp(fwidth(grid)*.54,.002,.28);
    vec2 q=fract(grid)-.5;
    float room=rand(floor(grid)+seed*95.);
    vec3 pigment=sRGBTransferOETF(vec4(tint,1.)).rgb;
    vec3 wall=mix(pigment,vec3(.99,.71,.49),.18);
    if(office) wall=mix(pigment,vec3(.89,.91,.85),.50);
    if(!office && seed<.78){
      vec2 brick=vec2(x/.48,y/.23);
      brick.x+=.5*mod(floor(brick.y),2.);
      wall+=.055*joints(brick);
    }
    vec3 limestone=vec3(1.,.93,.78);
    #ifdef USAQUEN
      if(h<15.){
        vec3 trim=seed>.66?vec3(.12,.4,.40):seed>.35?vec3(.64,.24,.17):vec3(.37,.24,.19);
        wall=mix(wall,limestone,.38+.43*step(.55,seed));
        if(y<.72 || y>h-.31) wall=trim;
        if(w>1.55 && y>.34 && y<h-.31){
          vec2 size=vec2(.24,.325);
          if(y<3.65 && (room>.72 || shop)) size=vec2(.335,.425);
          wall=mix(wall,trim,rect(q,size+.048,aa));
          vec3 pane=mix(vec3(.13,.22,.26),vec3(.32,.51,.56),room);
          if(room>.79) pane=vec3(.98,.69,.36);
          float bars=max(line(q.y-.12,.019),line(abs(q.x)-.092,.016));
          wall=mix(wall,mix(pane,trim,bars),rect(q,size,aa));
        }
        return wall;
      }
    #endif
    float band=line(y-h+.18,.17);
    if(seed>.53) band=max(band,line(q.y+.45,.037));
    wall=mix(wall,limestone,band*.87);
    if(w>1.55 && y>.12 && y<h-.18){
      vec2 size=office||shop ? vec2(.456,.38) : vec2(.24+.105*seed,.282);
      vec3 glass=mix(vec3(.14,.27,.34),vec3(.42,.66,.72),room);
      if(office) glass+=.095;
      glass+=step(.55,fract((x+y*.57)*.088))*.057;
      if(room>.78 && q.y>.13-room*.18) glass=mix(glass,limestone,.65);
      if(shop && room>.62) glass=vec3(.91,.63,.35);
      if(q.y>size.y-.08) glass*=.74;
      float bar=line(q.x,.017)*(1.-smoothstep(.06,.2,aa.x));
      if(office || room<.42) glass=mix(glass,vec3(.14,.22,.28),bar);
      float frame=rect(q,size+.037,aa);
      wall=mix(wall,q.y<-.21?limestone:vec3(.21,.24,.25),frame);
      wall=mix(wall,glass,rect(q,size,aa));
    }
    if(profile>0. && profile!=3. && profile!=7. && y>2.8 && y<3.94){
      vec2 label=vec2((x-w*.5)/min(12.,w)+.5,(y-2.8)/1.14);
      if(abs(label.x-.5)<.5){
        label.y=1.-(15.+profile+1.-label.y)/32.;
        wall=mix(vec3(.14,.23,.24),limestone,texture2D(signs,label).a);
      }
    }
    return wall*(.83+.17*smoothstep(0.,min(h,12.),y));
  }
`

const solids = `
  vec3 surface(vec2 uv){
    #ifdef GROUND
      #ifdef PARQUE93
      if(uv.x > -87. && uv.x < -37. && uv.y > -128. && uv.y < -90.){
        float space = min(min(abs(uv.x+83.),abs(uv.x+64.)),min(abs(uv.x+55.),abs(uv.x+41.)));
        float stripe = max(line(space-2.65,.08),line(mod(uv.y+124.,2.85)-1.425,.075)*step(space,2.7));
        return mix(vec3(.47,.48,.48),vec3(.95,.89,.74),stripe);
      }
      #else
      if(uv.x> -98. && uv.x< -73. && uv.y>39. && uv.y<107.) {
        float row=uv.y>74.?min(abs(uv.x+89.),abs(uv.x+79.)):min(abs(uv.x+94.),abs(uv.x+77.));
        float stripe=line(mod(uv.y-(uv.y>74.?77.:42.),2.85)-1.425,.075)*step(row,2.45);
        return mix(vec3(.49,.49,.48),vec3(1.,.9,.7),stripe);
      }
      if(uv.y < -154. || (uv.x>145. && uv.y<24.)){
        if(uv.x> -165. && uv.x< -71. && uv.y> -195.){
          float stripe=line(mod(uv.x+155.,3.)-1.5,.07)*step(min(abs(uv.y+163.),abs(abs(uv.y+184.)-5.)),2.48);
          return mix(vec3(.53,.54,.52),vec3(.97,.91,.75),stripe);
        }
        return vec3(.54,.70,.37)+.04*(rand(floor(uv*1.5))-.5);
      }
      #endif
      vec2 tile=uv/1.8;
      return vec3(.86,.79,.66)*(1.-.08*joints(tile)+.07*(rand(floor(tile))-.5));
    #elif defined(PARK)
      #ifdef USAQUEN
        vec3 pigment=sRGBTransferOETF(vec4(tint,1.)).rgb;
        if(n.y>.75 && distance(pigment,vec3(.77,.39,.247))<.01){
          vec2 clay=(uv.x>-13. && uv.x<4.6 && uv.y<-51.?uv.yx:uv)*vec2(2.2,1.25);
          return pigment*(1.-.17*joints(clay)+.11*(rand(floor(clay))-.5));
        }
        if(n.y>.98 && distance(pigment,vec3(.84,.596,.447))<.01){
          vec2 brick=uv*vec2(1.,1.9);
          brick.x+=.5*mod(floor(brick.y),2.);
          return pigment*(1.-.12*joints(brick)+.10*(rand(floor(brick))-.5));
        }
        if(n.y>.98 && distance(pigment,vec3(.576,.749,.333))<.01)
          return pigment+.065*(rand(floor(uv*3.))-.5);
      #else
      // Fountain basins and lawn use the flat colors from parque93.
      if(n.y>.98 && distance(tint,vec3(.0685,.2462,.2582))<.008){
        vec2 delta=uv-vec2(43.,clamp(floor(uv.y/5.2+.5),-1.,1.)*5.2);
        float ring=line(length(delta)-1.33,.07);
        return vec3(.29,.75,.79)+.28*ring;
      }
      if(n.y>.98 && distance(tint,vec3(.1274,.2159,.07036))<.008){
        float stripe=smoothstep(.45,.55,fract(uv.x/10.));
        return vec3(.57,.77,.335)+.029*stripe+.046*(rand(floor(uv*3.))-.5);
      }
      if(n.y>.98 && tint.r>.50 && tint.g>.38 && tint.b<.48){
        vec2 tile=uv*vec2(1.,1.9);
        tile.x+=.5*mod(floor(tile.y),2.);
        return mix(sRGBTransferOETF(vec4(tint,1.)).rgb,vec3(1.,.84,.61),.46)*(1.-.09*joints(tile));
      }
      #endif
    #endif
    return sRGBTransferOETF(vec4(tint,1.)).rgb;
  }
`

const fragment = `
  void main(){
    vec2 d=p.xz-center;
    vec2 uv = vec2(dot(d,axis),dot(d,vec2(-axis.y,axis.x)));
    #if defined(GROUND) || defined(ROAD) || defined(BRIDGE)
      if(max(abs(uv.x),abs(uv.y))>${half.toFixed(1)}) discard;
    #endif
    vec3 color = surface(uv);
    float facing=dot(n,sun);
    float light=sunlight()*smoothstep(-.12,.16,facing);
    vec3 cool=color*vec3(.57,.65,.77)+vec3(.055,.057,.09);
    vec3 warm=color*vec3(1.07,1.025,.96)+vec3(.032,.016,.0);
    color=mix(cool,warm,light*(.58+.42*max(0.,facing)));
    gl_FragColor=vec4(color,1.);
  }
`

export function palette(
  layout: Layout,
  shadow: THREE.DepthTexture,
  lightView: THREE.Matrix4,
  sun: THREE.Vector3,
) {
  const { park } = layout
  const uniforms = {
    lightView: { value: lightView },
    sun: { value: sun },
    shade: { value: shadow },
    center: { value: new THREE.Vector2(park.x, park.z) },
    axis: { value: new THREE.Vector2(Math.cos(park.rotation), -Math.sin(park.rotation)) },
    texel: { value: 1 / shadow.width },
    signs: { value: shopAtlas() },
  }
  const material = (kind: string, surface = solids, colors = false) =>
    new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: common + surface + fragment,
      uniforms,
      vertexColors: colors,
      side: kind === 'ROAD' || kind === 'BRIDGE' ? THREE.DoubleSide : THREE.FrontSide,
      defines: { [kind]: 1, [layout.id.toUpperCase()]: 1 },
    })
  return {
    park: material('PARK', solids, true),
    solid: material('SOLID', solids, true),
    trim: material('TRIM'),
    ground: material('GROUND'),
    block: material('BLOCK', buildings),
    road: material('ROAD', street),
    bridge: material('BRIDGE', solids, true),
  }
}

export type Palette = ReturnType<typeof palette>
