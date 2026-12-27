import * as THREE from 'three'

export const casterLayer = 1
const size = 1536
const depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType)
depth.minFilter = depth.magFilter = THREE.LinearFilter
depth.compareFunction = THREE.LessEqualCompare
export const streetLight = {
  streetDepth: { value: depth },
  streetMatrix: { value: new THREE.Matrix4() },
  streetCenter: { value: new THREE.Vector3() },
  streetStrength: { value: 0 },
  streetScale: { value: 1 },
}

// Hardware depth comparisons filter each sample. Fade the edge of this
// nearby patch before it can reach the edge of the orthographic projection.
export const streetShade = `
  uniform highp sampler2DShadow streetDepth;
  uniform mat4 streetMatrix;
  uniform vec3 streetCenter;
  uniform float streetStrength, streetScale;
  float streetShadow(vec3 p, vec3 n){
    if(streetStrength<=0.) return 0.;
    float fade=1.-smoothstep(74.,112.,distance(streetCenter,p)/streetScale);
    if(fade<=0.) return 0.;
    vec3 q=(streetMatrix*vec4(p+n*.16*streetScale,1.)).xyz*.5+.5;
    q.z-=.00019*streetScale;
    if(streetScale>1.)return (1.-texture(streetDepth,q))*fade*streetStrength;
    vec2 t=vec2(.74/${size.toFixed(1)},0.);
    float lit=texture(streetDepth,q+vec3(t,0.))+texture(streetDepth,q-vec3(t,0.))
             +texture(streetDepth,q+vec3(t.yx,0.))+texture(streetDepth,q-vec3(t.yx,0.));
    return (1.-lit*.25)*fade*streetStrength;
  }
`

// Only static nearby casters appear in this pass. Reuse their depth map
// between frames while the player, street geometry and sun stay in place.
export function createStreetShadows(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const target = new THREE.WebGLRenderTarget(size, size, { depthTexture: depth })
  renderer.initRenderTarget(target)
  const camera = new THREE.OrthographicCamera(-126, 126, 126, -126, 0.1, 750)
  camera.layers.set(casterLayer)
  const solid = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })
  const last = new THREE.Vector3()
  const center = streetLight.streetCenter.value
  let previous = -1,
    lastRefresh = 0
  return (
    x: number,
    y: number,
    z: number,
    sun: THREE.Vector3,
    night: number,
    revision: number,
    local: boolean,
  ) => {
    const scale = local ? 1 : 5
    streetLight.streetStrength.value = (local ? 1 : 0.72) * (1 - THREE.MathUtils.smoothstep(night, 0, 0.82))
    if (!streetLight.streetStrength.value) {
      previous = -1
      return
    }
    const now = performance.now()
    const moved =
      scale !== streetLight.streetScale.value || Math.hypot(x - center.x, z - center.z) > 18 * scale
    if (
      previous >= 0 &&
      !moved &&
      last.distanceToSquared(sun) < 0.00012 &&
      (previous === revision || now - lastRefresh < 220)
    )
      return
    lastRefresh = now
    previous = revision
    streetLight.streetScale.value = scale
    camera.zoom = 1 / scale
    camera.far = local ? 750 : 1600
    camera.updateProjectionMatrix()
    last.copy(sun)
    center.set(x, y, z)
    camera.position.copy(center).addScaledVector(sun, local ? 420 : 850)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    streetLight.streetMatrix.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    scene.overrideMaterial = solid
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    scene.overrideMaterial = null
  }
}
