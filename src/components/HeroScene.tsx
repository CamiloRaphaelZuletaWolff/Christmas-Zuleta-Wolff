import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

/* ------------------------------------------------------------------
   Escena navideña procedural (sin modelos ni texturas que descargar).
   - Todo lo que "brilla" se calcula en shaders, nunca con gradientes de
     canvas (Safari los tramea con ruido de color).
   - Sin post-procesado: en teléfonos los render targets dan manchas.
   - La cámara es una función pura del scroll del hero (+ un vaivén suave).
------------------------------------------------------------------- */

const C = {
  skyTop: '#060f1c',
  skyMid: '#0d2236',
  horizon: '#2c4a63',
  snow: '#dfe9f3',
  pine: ['#1b4a37', '#20573f', '#255f45', '#2b6a4c'],
  farPine: '#16382c',
  trunk: '#5a3a26',
  red: '#c3283b',
  gold: '#e0b35a',
  cream: '#f4ead6',
  warm: '#ffcf87',
}

type Props = {
  progress: React.RefObject<number>
  /** Fracción (0–1) de la altura del hero libre de texto, medida desde arriba. */
  freeTop: React.RefObject<number>
  reducedMotion: boolean
  isPhone: boolean
  active: boolean
}

export default function HeroScene({ progress, freeTop, reducedMotion, isPhone, active }: Props) {
  return (
    <Canvas
      flat
      dpr={isPhone ? [1.5, 2] : [1, 2]}
      gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
      camera={{ fov: 38, near: 0.1, far: 120, position: [0, 2.4, 11] }}
      frameloop={active ? (reducedMotion ? 'demand' : 'always') : 'never'}
      onCreated={({ scene }) => {
        scene.fog = new THREE.Fog(C.horizon, 9, 34)
      }}
      aria-hidden
    >
      <Sky />
      <hemisphereLight args={['#9fb9d6', '#3a2b22', 1.1]} />
      <directionalLight position={[-6, 9, 4]} intensity={1.15} color="#c9dcff" />
      <pointLight position={[0, 2.2, 1.6]} intensity={9} distance={7} decay={1.6} color={C.warm} />
      <Ground />
      <Forest count={isPhone ? 46 : 70} />
      <Moon />
      <Tree />
      <Gifts />
      <SkyStars count={isPhone ? 160 : 260} />
      <Snow count={isPhone ? 380 : 700} reducedMotion={reducedMotion} />
      <CameraRig progress={progress} freeTop={freeTop} reducedMotion={reducedMotion} />
    </Canvas>
  )
}

/* ---------------- cámara ---------------- */

function CameraRig({
  progress,
  freeTop,
  reducedMotion,
}: {
  progress: React.RefObject<number>
  freeTop: React.RefObject<number>
  reducedMotion: boolean
}) {
  const { camera, size, invalidate } = useThree()
  const look = useMemo(() => new THREE.Vector3(), [])
  const right = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    if (!reducedMotion) return
    const onScroll = () => invalidate()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [reducedMotion, invalidate])

  useFrame(({ clock }) => {
    const cam = camera as THREE.PerspectiveCamera
    const aspect = size.width / size.height
    const portrait = aspect < 0.9
    const p = THREE.MathUtils.clamp(progress.current ?? 0, 0, 1)
    const e = p * p * (3 - 2 * p) // smoothstep
    const t = reducedMotion ? 0 : clock.elapsedTime
    const sway = Math.sin(t * 0.18) * 0.16 + e * 0.35
    const tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))

    if (portrait) {
      // Teléfono: el árbol (con regalos y estrella) ocupa exactamente el hueco
      // que deja el texto arriba. Cámara recta + desplazamiento de lente
      // (setViewOffset): las verticales del árbol no se deforman.
      const yb = -0.1
      const yt = TREE_TOP + 0.5
      const span = yt - yb
      const yc = (yb + yt) / 2
      const top = 0.045
      const bottom = THREE.MathUtils.clamp((freeTop.current ?? 0.55) - 0.015, 0.3, 0.9)
      const distH = span / (2 * (bottom - top)) / tanV
      const distW = 2.7 / (tanV * aspect)
      const dist = Math.max(distH, distW)
      const center = (top + bottom) / 2
      const r = dist * (1 - 0.3 * e)

      cam.position.set(Math.sin(sway) * r, yc + e * 1.3, Math.cos(sway) * r)
      look.set(0, yc + e * 1.5, 0)
      cam.lookAt(look)
      cam.setViewOffset(size.width, size.height, 0, (0.5 - center) * size.height, size.width, size.height)
      return
    }

    // Pantalla ancha: el título a la izquierda, el árbol a la derecha.
    if (cam.view?.enabled) cam.clearViewOffset()
    const fitH = 3.4 / tanV
    const fitW = 2.6 / (tanV * aspect)
    const dist = Math.max(fitH, fitW, 8.5)
    const r = dist - e * dist * 0.28
    cam.position.set(Math.sin(sway) * r, 2.1 + e * 1.6, Math.cos(sway) * r)
    look.set(0, 2.05 + e * 1.3, 0)
    right.set(Math.cos(sway), 0, -Math.sin(sway))
    look.addScaledVector(right, -Math.min(3.2, (aspect - 0.9) * 2.4))
    cam.lookAt(look)
  })
  return null
}

/* ---------------- cielo, suelo, fondo ---------------- */

function Sky() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color(C.skyTop) },
          mid: { value: new THREE.Color(C.skyMid) },
          bottom: { value: new THREE.Color(C.horizon) },
        },
        vertexShader: /* glsl */ `
          varying vec3 vPos;
          void main() {
            vPos = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 top; uniform vec3 mid; uniform vec3 bottom;
          varying vec3 vPos;
          void main() {
            float h = vPos.y;
            vec3 col = mix(bottom, mid, smoothstep(-0.02, 0.22, h));
            col = mix(col, top, smoothstep(0.2, 0.75, h));
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  return (
    <mesh material={mat} renderOrder={-1}>
      <sphereGeometry args={[80, 32, 16]} />
    </mesh>
  )
}

function Ground() {
  const geo = useMemo(() => {
    const g = new THREE.CircleGeometry(40, 64, 0, Math.PI * 2)
    g.rotateX(-Math.PI / 2)
    // Ondulaciones suaves de nieve, planas junto al árbol.
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const d = Math.hypot(x, z)
      const k = THREE.MathUtils.smoothstep(d, 3, 9)
      pos.setY(i, (Math.sin(x * 0.45) * Math.cos(z * 0.38) * 0.35 + Math.sin(x * 0.13 + z * 0.2) * 0.5) * k)
    }
    g.computeVertexNormals()
    return g
  }, [])
  return (
    <group>
      <mesh geometry={geo}>
        <meshStandardMaterial color={C.snow} roughness={1} />
      </mesh>
      <Glow position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={5.2} color={C.warm} strength={0.55} />
      <ContactShadow />
    </group>
  )
}

/** Sombra suave bajo el árbol y los regalos (sin shadow maps). */
function ContactShadow() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {},
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          void main(){
            float d = length(vUv - 0.5) * 2.0;
            float a = (1.0 - smoothstep(0.0, 1.0, d)) * 0.42;
            gl_FragColor = vec4(0.08, 0.12, 0.16, a);
          }`,
      }),
    [],
  )
  return (
    <mesh material={mat} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0.1]} scale={[4.2, 3.2, 1]}>
      <planeGeometry />
    </mesh>
  )
}

function Forest({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geo = useMemo(() => {
    const parts = [
      new THREE.ConeGeometry(1, 1.6, 7).translate(0, 1.0, 0),
      new THREE.ConeGeometry(0.78, 1.3, 7).translate(0, 1.75, 0),
      new THREE.ConeGeometry(0.52, 1.0, 7).translate(0, 2.35, 0),
    ]
    const merged = mergeGeometries(parts)
    parts.forEach((p) => p.dispose())
    return merged
  }, [])
  useEffect(() => {
    const m = ref.current
    if (!m) return
    const rand = mulberry32(7)
    const o = new THREE.Object3D()
    for (let i = 0; i < count; i++) {
      // Anillo detrás y a los lados; deja libre el frente para la cámara.
      const a = Math.PI * (0.58 + rand() * 1.84) + Math.PI / 2
      const r = 6.5 + rand() * 14
      o.position.set(Math.cos(a) * r, -0.15, Math.sin(a) * r)
      const s = 0.7 + rand() * 1.1
      o.scale.set(s, s * (0.9 + rand() * 0.5), s)
      o.rotation.y = rand() * Math.PI
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  }, [count])
  return (
    <instancedMesh ref={ref} args={[geo, undefined, count]}>
      <meshStandardMaterial color={C.farPine} roughness={0.95} flatShading />
    </instancedMesh>
  )
}

function Moon() {
  return (
    <group position={[-4.5, 13, -30]}>
      <mesh>
        <sphereGeometry args={[1.1, 24, 16]} />
        <meshBasicMaterial color="#f6efdc" fog={false} />
      </mesh>
      <Glow scale={9} color="#cfe0ff" strength={0.35} />
    </group>
  )
}

/* ---------------- árbol ---------------- */

const TIERS = [
  { y: 0.55, r: 1.55, h: 1.7 },
  { y: 1.35, r: 1.25, h: 1.5 },
  { y: 2.1, r: 0.95, h: 1.3 },
  { y: 2.8, r: 0.62, h: 1.1 },
]
const TREE_TOP = TIERS[3].y + TIERS[3].h

/** Radio del cono del árbol a una altura dada (para colgar adornos sobre la superficie). */
function radiusAt(y: number) {
  let r = 0
  for (const t of TIERS) {
    if (y >= t.y && y <= t.y + t.h) r = Math.max(r, t.r * (1 - (y - t.y) / t.h))
  }
  return r
}

function Tree() {
  const tiers = useMemo(
    () =>
      TIERS.map((t, i) => {
        const g = new THREE.ConeGeometry(t.r, t.h, 10, 1)
        g.translate(0, t.y + t.h / 2, 0)
        g.rotateY(i * 0.4)
        return g
      }),
    [],
  )

  return (
    <group>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.18, 0.24, 0.6, 8]} />
        <meshStandardMaterial color={C.trunk} roughness={0.9} />
      </mesh>
      {tiers.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshStandardMaterial color={C.pine[i]} roughness={0.85} flatShading />
        </mesh>
      ))}
      <Ornaments />
      <TreeLights />
      <Star />
    </group>
  )
}

function Ornaments() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const items = useMemo(() => {
    const rand = mulberry32(3)
    const palette = [C.red, C.gold, C.cream, C.red, C.gold]
    const out: { p: THREE.Vector3; s: number; c: string }[] = []
    for (const t of TIERS) {
      const n = Math.round(t.r * 7)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand() * 0.5
        const y = t.y + 0.12 + rand() * 0.25
        const r = radiusAt(y) + 0.03
        out.push({
          p: new THREE.Vector3(Math.cos(a) * r, y - 0.06, Math.sin(a) * r),
          s: 0.075 + rand() * 0.045,
          c: palette[Math.floor(rand() * palette.length)],
        })
      }
    }
    return out
  }, [])

  useEffect(() => {
    const m = ref.current
    if (!m) return
    const o = new THREE.Object3D()
    const col = new THREE.Color()
    items.forEach((it, i) => {
      o.position.copy(it.p)
      o.scale.setScalar(it.s)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, col.set(it.c))
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [items])

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]}>
      <sphereGeometry args={[1, 16, 12]} />
      <meshStandardMaterial roughness={0.28} metalness={0.15} emissive="#3a1a08" emissiveIntensity={0.25} />
    </instancedMesh>
  )
}

/** Guirnalda en espiral: puntos que titilan, dibujados en el shader. */
function TreeLights() {
  const count = 74
  const { geo, mat } = useMemo(() => {
    const pos = new Float32Array(count * 3)
    const col = new Float32Array(count * 3)
    const phase = new Float32Array(count)
    const warm = [new THREE.Color('#ffd27a'), new THREE.Color('#fff1c9'), new THREE.Color('#ffb15e')]
    for (let i = 0; i < count; i++) {
      const t = i / count
      const y = 0.75 + t * (TREE_TOP - 1.0)
      const a = t * Math.PI * 2 * 4.2
      const r = radiusAt(y) * 0.92 + 0.06
      pos.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3)
      const c = warm[i % warm.length]
      col.set([c.r, c.g, c.b], i * 3)
      phase[i] = (i * 2.399) % (Math.PI * 2)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uScale;
        attribute vec3 aColor; attribute float aPhase;
        varying vec3 vColor; varying float vTw;
        void main(){
          vColor = aColor;
          vTw = 0.65 + 0.35 * sin(uTime * 2.2 + aPhase);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = uScale * (0.42 + 0.18 * vTw) * 300.0 / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor; varying float vTw;
        void main(){
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float core = smoothstep(0.32, 0.0, d);
          float halo = exp(-d * d * 5.0) * 0.55;
          float a = (core + halo) * vTw * (1.0 - smoothstep(0.85, 1.0, d));
          gl_FragColor = vec4(vColor * a, a);
          #include <colorspace_fragment>
        }`,
    })
    return { geo: g, mat: m }
  }, [])

  const { gl } = useThree()
  useFrame(({ clock }) => {
    mat.uniforms.uTime.value = clock.elapsedTime
    mat.uniforms.uScale.value = gl.getPixelRatio()
  })
  return <points geometry={geo} material={mat} />
}

function Star() {
  const ref = useRef<THREE.Group>(null)
  const geo = useMemo(() => {
    const shape = new THREE.Shape()
    const spikes = 5
    for (let i = 0; i <= spikes * 2; i++) {
      const r = i % 2 === 0 ? 0.34 : 0.15
      const a = (i / (spikes * 2)) * Math.PI * 2 + Math.PI / 2
      const x = Math.cos(a) * r
      const y = Math.sin(a) * r
      if (i === 0) shape.moveTo(x, y)
      else shape.lineTo(x, y)
    }
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 2,
    })
    g.center()
    return g
  }, [])
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.y = Math.sin(clock.elapsedTime * 0.6) * 0.5
  })
  return (
    <group position={[0, TREE_TOP + 0.12, 0]}>
      <group ref={ref}>
        <mesh geometry={geo}>
          <meshStandardMaterial color="#f3c862" emissive="#ffb938" emissiveIntensity={0.9} roughness={0.35} metalness={0.3} />
        </mesh>
      </group>
      <Glow scale={2.6} color="#ffd88a" strength={0.75} billboard />
    </group>
  )
}

/* ---------------- regalos ---------------- */

const GIFTS = [
  { p: [-1.15, 0, 1.05], s: [0.7, 0.55, 0.62], ry: 0.35, box: C.red, ribbon: C.gold },
  { p: [0.95, 0, 1.2], s: [0.55, 0.72, 0.55], ry: -0.5, box: C.cream, ribbon: C.red },
  { p: [0.1, 0, 1.55], s: [0.5, 0.36, 0.5], ry: 0.15, box: '#2f7a57', ribbon: C.cream },
  { p: [-1.6, 0, 0.1], s: [0.45, 0.42, 0.45], ry: 0.7, box: C.gold, ribbon: C.red },
  { p: [1.55, 0, 0.15], s: [0.62, 0.4, 0.5], ry: -0.2, box: '#8e1d2c', ribbon: C.gold },
] as const

function Gifts() {
  return (
    <group>
      {GIFTS.map((g, i) => (
        <Gift key={i} {...g} />
      ))}
    </group>
  )
}

function Gift({
  p,
  s,
  ry,
  box,
  ribbon,
}: {
  p: readonly number[]
  s: readonly number[]
  ry: number
  box: string
  ribbon: string
}) {
  const [w, h, d] = s
  const rw = Math.min(w, d) * 0.16
  return (
    <group position={[p[0], p[1], p[2]]} rotation={[0, ry, 0]}>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={box} roughness={0.6} />
      </mesh>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[rw, h + 0.012, d + 0.012]} />
        <meshStandardMaterial color={ribbon} roughness={0.4} metalness={0.2} />
      </mesh>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w + 0.012, h + 0.012, rw]} />
        <meshStandardMaterial color={ribbon} roughness={0.4} metalness={0.2} />
      </mesh>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * rw * 0.9, h + rw * 0.55, 0]} rotation={[0, Math.PI / 2, k * 0.55]} scale={[1, 1, 0.6]}>
          <torusGeometry args={[rw * 0.75, rw * 0.28, 8, 16]} />
          <meshStandardMaterial color={ribbon} roughness={0.4} metalness={0.2} />
        </mesh>
      ))}
    </group>
  )
}

/* ---------------- partículas ---------------- */

function Snow({ count, reducedMotion }: { count: number; reducedMotion: boolean }) {
  const { geo, mat } = useMemo(() => {
    const rand = mulberry32(11)
    const pos = new Float32Array(count * 3)
    const phase = new Float32Array(count)
    const speed = new Float32Array(count)
    const scale = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      pos.set([(rand() - 0.5) * 22, rand() * 12, (rand() - 0.5) * 18 + 2], i * 3)
      phase[i] = rand() * Math.PI * 2
      speed[i] = 0.25 + rand() * 0.45
      scale[i] = 0.5 + rand() * 0.9
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
    g.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1))
    g.setAttribute('aScale', new THREE.BufferAttribute(scale, 1))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6, 2), 30)
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uScale;
        attribute float aPhase; attribute float aSpeed; attribute float aScale;
        varying float vFade;
        void main(){
          vec3 p = position;
          p.y = mod(p.y - uTime * aSpeed, 12.0) - 0.5;
          p.x += sin(uTime * 0.5 + aPhase) * 0.35;
          p.z += cos(uTime * 0.4 + aPhase * 1.7) * 0.3;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vFade = smoothstep(-0.5, 0.6, p.y) * (1.0 - smoothstep(26.0, 34.0, -mv.z));
          gl_PointSize = uScale * aScale * 34.0 / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vFade;
        void main(){
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.25, d) * 0.85 * vFade;
          gl_FragColor = vec4(vec3(1.0), a);
          #include <colorspace_fragment>
        }`,
    })
    return { geo: g, mat: m }
  }, [count])

  const { gl } = useThree()
  useFrame(({ clock }) => {
    mat.uniforms.uTime.value = reducedMotion ? 3 : clock.elapsedTime
    mat.uniforms.uScale.value = gl.getPixelRatio()
  })
  return <points geometry={geo} material={mat} frustumCulled={false} />
}

function SkyStars({ count }: { count: number }) {
  const { geo, mat } = useMemo(() => {
    const rand = mulberry32(21)
    const pos = new Float32Array(count * 3)
    const phase = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2
      const el = 0.12 + Math.pow(rand(), 0.7) * 1.2
      const r = 70
      pos.set([Math.cos(a) * Math.cos(el) * r, Math.sin(el) * r, Math.sin(a) * Math.cos(el) * r], i * 3)
      phase[i] = rand() * 6.28
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: { uTime: { value: 0 }, uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uScale; attribute float aPhase; varying float vA;
        void main(){
          vA = 0.45 + 0.4 * sin(uTime * 1.3 + aPhase);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = uScale * (1.4 + fract(aPhase) * 1.6);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main(){
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vec3(1.0, 0.97, 0.9), smoothstep(1.0, 0.0, d) * vA);
          #include <colorspace_fragment>
        }`,
    })
    return { geo: g, mat: m }
  }, [count])
  const { gl } = useThree()
  useFrame(({ clock }) => {
    mat.uniforms.uTime.value = clock.elapsedTime
    mat.uniforms.uScale.value = gl.getPixelRatio()
  })
  return <points geometry={geo} material={mat} frustumCulled={false} />
}

/* ---------------- utilidades ---------------- */

/** Halo radial calculado por píxel en el shader (aditivo, sin texturas). */
function Glow({
  color,
  strength = 0.6,
  billboard = false,
  ...props
}: {
  color: string
  strength?: number
  billboard?: boolean
  position?: [number, number, number]
  rotation?: [number, number, number]
  scale?: number
}) {
  const ref = useRef<THREE.Mesh>(null)
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color(color) }, uStrength: { value: strength } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor; uniform float uStrength; varying vec2 vUv;
          void main(){
            float d = length(vUv - 0.5) * 2.0;
            float a = pow(max(0.0, 1.0 - d), 2.4) * uStrength;
            gl_FragColor = vec4(uColor * a, a);
            #include <colorspace_fragment>
          }`,
      }),
    [color, strength],
  )
  useFrame(({ camera }) => {
    if (billboard && ref.current) ref.current.quaternion.copy(camera.quaternion)
  })
  return (
    <mesh ref={ref} material={mat} {...props}>
      <planeGeometry />
    </mesh>
  )
}

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Une geometrías no indexadas/indexadas simples (solo posición + normal). */
function mergeGeometries(list: THREE.BufferGeometry[]) {
  const geos = list.map((g) => (g.index ? g.toNonIndexed() : g))
  let total = 0
  geos.forEach((g) => (total += g.attributes.position.count))
  const pos = new Float32Array(total * 3)
  const nor = new Float32Array(total * 3)
  let off = 0
  geos.forEach((g) => {
    pos.set(g.attributes.position.array as Float32Array, off * 3)
    nor.set(g.attributes.normal.array as Float32Array, off * 3)
    off += g.attributes.position.count
  })
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  return out
}
