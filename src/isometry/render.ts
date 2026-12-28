import * as THREE from 'three'
import { elevation, half, layouts, type District } from './district.ts'
import { neighborhoodModel } from './model.ts'
import { palette } from './paint.ts'
import { slope, type View } from './view.ts'

// An orthographic depth buffer is linear in metres. Trace fine ink edges
// on the near side of silhouettes and soften the ground at contact points.
function print(target: THREE.WebGLRenderTarget) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      painting: { value: target.texture },
      depth: { value: target.depthTexture },
      centerUV: { value: new THREE.Vector2() },
      pixel: { value: new THREE.Vector2() },
      metres: { value: 1 },
    },
    vertexShader: `
      varying vec2 st;
      void main(){ st = uv; gl_Position=vec4(position.xy,0.,1.); }
    `,
    fragmentShader: `
      varying vec2 st;
      uniform sampler2D painting, depth;
      uniform vec2 pixel, centerUV;
      uniform float metres;
      float z(vec2 d) { return texture2D(depth, st+d*pixel).r*1600.; }
      void main(){
        vec3 color=texture2D(painting,st).rgb;
        float center=z(vec2(0.));
        if(center>1599.) {
          vec2 pos=(st-centerUV)*metres/pixel;
          float d=abs(pos.x)+abs(pos.y+23.)/${slope}-${half * Math.SQRT2};
          color*=1.-.21*(1.-smoothstep(-9.,19.,d));
        }
        float edge=0., ao=0.;
        for(int i=0;i<4;i++){
          float a=float(i)*1.570796;
          vec2 d=vec2(cos(a),sin(a));
          edge=max(edge,z(d)-center);
          float gap=center-z(d*3.);
          ao+=smoothstep(1.4,3.,gap/metres)*(1.-smoothstep(3.,8.,gap));
        }
        float ink=smoothstep(1.6,4.,edge/metres);
        color=mix(color,vec3(.10,.19,.22),ink*.44);
        color*=1.-ao*.06;
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        gl_FragColor=vec4(color+(grain-.5)*.033,1.);
      }
    `,
  })
  return new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
}

export function illustration(canvas: HTMLCanvasElement, overview: HTMLCanvasElement, data: District) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'low-power' })
  const layout = layouts[data.id]
  const { park, world } = layout
  const ground = elevation(data)
  const origin = new THREE.Vector3(park.x, ground(park.x, park.z), park.z)
  const sun = (
    data.id === 'usaquen' ? new THREE.Vector3(-0.91, 1, -0.18) : new THREE.Vector3(0.97, 1, 0.1)
  ).normalize()
  const light = new THREE.OrthographicCamera(-376, 376, 376, -376, 1, 1200)
  light.position.copy(origin).addScaledVector(sun, 600)
  light.lookAt(origin)
  light.updateMatrixWorld()
  const size = Math.min(
    matchMedia('(pointer: coarse)').matches ? 2048 : 3072,
    renderer.capabilities.maxTextureSize,
  )
  const shade = new THREE.DepthTexture(size, size, THREE.UnsignedIntType)
  shade.compareFunction = THREE.LessEqualCompare
  shade.magFilter = shade.minFilter = THREE.LinearFilter
  const shadow = new THREE.WebGLRenderTarget(size, size, { depthTexture: shade, format: THREE.RedFormat })
  const paint = palette(
    layout,
    shade,
    new THREE.Matrix4().multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse),
    sun,
  )
  const scene = neighborhoodModel(data, ground, paint)
  // Only the viewer moves. Reuse the same sun map for every pan and turn.
  const solid = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })
  function cast() {
    renderer.setRenderTarget(shadow)
    scene.overrideMaterial = solid
    renderer.render(scene, light)
    scene.overrideMaterial = null
    renderer.setRenderTarget(null)
  }
  cast()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1601)
  const target = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1) })
  const page = print(target)
  const flat = new THREE.Camera()
  const paper = new THREE.Color().setRGB(0.91, 0.89, 0.8)
  renderer.setClearColor(paper)
  const aim = new THREE.Vector3()
  function paintView(view: View, u: number, v: number, w: number, h: number, pixels: number) {
    if (target.width !== w || target.height !== h) {
      renderer.setSize(w, h, false)
      target.setSize(w, h)
      page.material.uniforms.pixel.value.set(1 / w, 1 / h)
    }
    const center = view.offset(0, 0),
      anchor = view.offset(u, v)
    const scale = pixels / view.pixels
    page.material.uniforms.centerUV.value.set(
      0.5 + ((center.x - anchor.x) * scale) / w,
      0.5 - ((center.y - anchor.y) * scale) / h,
    )
    page.material.uniforms.metres.value = 1 / pixels
    camera.right = w / (2 * pixels)
    camera.top = h / (2 * pixels)
    camera.left = -camera.right
    camera.bottom = -camera.top
    const { x, z } = world(u, v)
    aim.set(x, origin.y + 5, z)
    const r = Math.sqrt(1 - slope * slope)
    camera.position
      .set(Math.sin(view.bearing) * r, slope, Math.cos(view.bearing) * r)
      .multiplyScalar(800)
      .add(aim)
    camera.lookAt(aim)
    camera.updateProjectionMatrix()
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(page, flat)
  }

  // For a fixed orthographic bearing, panning and zooming are exactly a
  // translation and a uniform scale. Composite the last detailed frame over
  // a full-map print while moving, then resolve the new view at native detail.
  const density = 2
  const background = overview.getContext('2d')!
  let bearing = NaN
  let last = { u: 0, v: 0, pixels: 0 }
  let timer = 0
  function render(view: View) {
    clearTimeout(timer)
    const rotated = bearing !== view.bearing
    if (rotated) {
      bearing = view.bearing
      overview.width = 760 * density
      overview.height = 520 * density
      paintView(view, 0, 0, overview.width, overview.height, density)
      background.drawImage(canvas, 0, 0)
    }
    function place(layer: HTMLCanvasElement, u: number, v: number, pixels: number) {
      const { x, y } = view.offset(u, v)
      layer.style.transform = `translate(-50%,-50%) translate3d(${x}px,${y}px,0) scale(${view.pixels / pixels})`
    }
    place(overview, 0, 0, density)
    function resolve() {
      const ratio = Math.min(
        2,
        Math.max(1.25, devicePixelRatio),
        Math.sqrt(3000000 / (view.width * view.height)),
      )
      const w = Math.round(view.width * ratio),
        h = Math.round(view.height * ratio)
      paintView(view, view.u, view.v, w, h, view.pixels * ratio)
      last = { u: view.u, v: view.v, pixels: view.pixels * ratio }
      place(canvas, last.u, last.v, last.pixels)
    }
    if (rotated) resolve()
    else {
      place(canvas, last.u, last.v, last.pixels)
      timer = window.setTimeout(resolve, 120)
    }
  }
  return { cast, render }
}
