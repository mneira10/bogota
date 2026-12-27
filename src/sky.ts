import * as THREE from 'three'

export function createSky(scene: THREE.Scene) {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(25000, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
      fragmentShader: `
      varying vec3 direction;
      void main() {
        vec3 d = normalize(direction);
        float t = max(d.y, 0.);
        vec3 nearSky = vec3(.88,.94,.94);
        vec3 midSky = vec3(.39,.75,.94);
        vec3 highSky = vec3(.055,.39,.76);
        vec3 sky = mix(nearSky, midSky, 1. - exp(-5.5*t));
        sky = mix(sky, highSky, 1. - exp(-2.7*t));
        float sun = max(0., dot(normalize(vec3(1.,.65,-.5)),d));
        sky += vec3(.24,.18,.11)*pow(sun,9.) + vec3(.8,.75,.5)*pow(sun,850.);
        gl_FragColor = vec4(sky,1.);
      }`,
    }),
  )
  dome.renderOrder = -10
  scene.add(dome)
  // Clusters of irregular, low-poly cumulus clouds with cool, flattened bases.
  let seed = 260
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
  const positions: number[] = [],
    colors: number[] = []
  const puff = new THREE.IcosahedronGeometry(1, 1).attributes.position
  const cloud = new THREE.Color('#fffcf0')
  const shade = new THREE.Color('#b5d6e9')
  const color = new THREE.Color()
  const v = new THREE.Vector3()
  for (let i = 0; i < 49; i++) {
    const theta = i * 2.4
    const radius = 4000 + random() * 13200
    const x = Math.cos(theta) * radius,
      z = Math.sin(theta) * radius
    const y = 1450 + random() * 2300
    const scale = 180 + random() * 440
    for (let j = -4; j <= 4; j++) {
      const s = (0.45 + random() * 0.64) * (1 - 0.12 * Math.abs(j))
      const cx = x + j * scale * 0.58
      const cz = z + scale * (random() - 0.5)
      for (let k = 0; k < puff.count; k++) {
        v.fromBufferAttribute(puff, k)
        const h = Math.max(0, (v.y + 0.45) * s)
        positions.push(cx + v.x * s * scale * 1.35, y + h * scale * 0.78, cz + v.z * s * scale * 1.15)
        color.copy(shade).lerp(cloud, Math.min(1, 0.34 + h * 1.8 + 0.1 * v.x))
        colors.push(color.r, color.g, color.b)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const clouds = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }))
  scene.add(clouds)
  return (camera: THREE.Camera, time: number) => {
    dome.position.copy(camera.position)
    clouds.position.set(
      camera.position.x * 0.7 + Math.sin(time * 0.012) * 170,
      camera.position.y,
      camera.position.z * 0.7,
    )
  }
}
