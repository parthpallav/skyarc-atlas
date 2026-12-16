/* eslint-disable */
// From github.com/maruakshay/rajkot (MIT, Akshay Maru). See ../NOTICE.md.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Q } from '../quality.js'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

function colored(g, color) {
  g = g.toNonIndexed()
  const c = new THREE.Color(color)
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3))
  return g
}

// Instances split into 1 km tiles: off-screen tiles are frustum-culled, far ones hidden (fog covers them).
function TiledInstances({ items, stride, geo, material, maxDist, setup, castShadow = false }) {
  const tiles = useMemo(() => {
    const m = new Map()
    const n = items.length / stride
    for (let i = 0; i < n; i++) {
      const x = items[i * stride], z = items[i * stride + (stride === 3 ? 2 : 1)]
      const k = Math.floor(x / 1000) + ',' + Math.floor(z / 1000)
      if (!m.has(k)) m.set(k, [])
      m.get(k).push(i)
    }
    return [...m.values()]
  }, [items, stride])
  const refs = useRef([])
  useLayoutEffect(() => {
    const o = new THREE.Object3D(), c = new THREE.Color()
    tiles.forEach((idx, t) => {
      const mesh = refs.current[t]
      idx.forEach((i, j) => {
        setup(i, o, c)
        o.updateMatrix()
        mesh.setMatrixAt(j, o.matrix)
        if (mesh.instanceColor || c.userSet) mesh.setColorAt(j, c)
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    })
  }, [tiles, setup])
  useFrame(({ camera }) => {
    for (const mesh of refs.current) {
      if (!mesh?.boundingSphere) continue
      mesh.visible = camera.position.distanceTo(mesh.boundingSphere.center) - mesh.boundingSphere.radius < maxDist
    }
  })
  return tiles.map((idx, t) => (
    <instancedMesh key={t} ref={(el) => el && (refs.current[t] = el)} args={[geo, material, idx.length]} castShadow={castShadow} receiveShadow />
  ))
}

const GREENS = ['#4f7a35', '#5d8a3c', '#3f6b2e', '#6b8f3f', '#56783a', '#7c8f45']
// Neem / gulmohar style trees (low-poly)
export function Trees({ data }) {
  const geo = useMemo(() => {
    const trunk = colored(new THREE.CylinderGeometry(0.22, 0.35, 3.2, 5, 1, true).translate(0, 1.6, 0), '#5a4330')
    const c1 = colored(new THREE.IcosahedronGeometry(2.9, 0).scale(1, 0.8, 1).translate(0, 4.6, 0), '#ffffff')
    const c2 = colored(new THREE.IcosahedronGeometry(2.1, 0).scale(1, 0.8, 1).translate(1.2, 5.6, 0.6), '#e8f0e0')
    return mergeGeometries([trunk, c1, c2])
  }, [])
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), [])
  const setup = useMemo(
    () => (i, o, c) => {
      const x = data[i * 4], z = data[i * 4 + 1], s = data[i * 4 + 2], r = data[i * 4 + 3]
      o.position.set(x, 0, z)
      o.rotation.set(0, r * 6.28, 0)
      o.scale.set(s, s * (0.85 + r * 0.3), s)
      c.set(r > 0.965 ? '#c8442b' : GREENS[Math.floor(r * GREENS.length)]) // the odd flowering gulmohar
      c.userSet = true
    },
    [data],
  )
  return <TiledInstances items={data} stride={4} geo={geo} material={material} maxDist={4500} setup={setup} castShadow />
}

const _d = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0)

// Sun/moon light whose shadow frustum follows the camera target, sized to the view.
export function SunLight({ dir, intensity, color }) {
  const light = useRef()
  const { controls, camera } = useThree()
  const last = useRef(0)
  useFrame(() => {
    const L = light.current
    if (!L || !controls) return
    const t = controls.target
    const dist = camera.position.distanceTo(t)
    const half = THREE.MathUtils.clamp(dist * 0.75, 200, 2200)
    if (Math.abs(half - last.current) > last.current * 0.08) {
      const sc = L.shadow.camera
      sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half
      sc.updateProjectionMatrix()
      L.shadow.normalBias = half / 1200
      last.current = half
    }
    // snap the shadow camera to whole shadow-map texels (in light space) so shadows don't
    // shimmer while the camera pans
    const d = _d.set(dir[0], dir[1], dir[2]).normalize()
    const right = _r.crossVectors(_up, d).normalize()
    const up = _u.crossVectors(d, right)
    const texel = (2 * last.current) / L.shadow.mapSize.x
    const a = Math.round(t.dot(right) / texel) * texel
    const b = Math.round(t.dot(up) / texel) * texel
    const c = t.dot(d)
    _s.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(d, c)
    L.target.position.copy(_s)
    L.position.copy(_s).addScaledVector(d, 4000)
    L.target.updateMatrixWorld()
  })
  return (
    <directionalLight
      ref={light}
      intensity={intensity}
      color={color}
      castShadow
      shadow-mapSize={[Q.shadowMap, Q.shadowMap]}
      shadow-camera-near={100}
      shadow-camera-far={9000}
      shadow-bias={-0.0004}
    />
  )
}

// Smooth arcing fly-to whenever `focus` changes
export function CameraRig({ focus }) {
  const three = useThree()
  const { camera, controls } = three
  const fly = useRef(null)
  useLayoutEffect(() => {
    if (!focus || !controls) return
    const [x, z] = focus.p
    const zoom = focus.zoom ?? 1
    fly.current = {
      t: 0,
      fromPos: camera.position.clone(),
      fromTarget: controls.target.clone(),
      toTarget: new THREE.Vector3(x, 0, z),
      toPos: new THREE.Vector3(x + 260 * zoom, 230 * zoom, z + 360 * zoom),
    }
  }, [focus, camera, controls])
  // Depth precision: push the near plane out as the camera rises (nothing can be closer than
  // the camera's height above the tallest roofs). This stops distant roads, footpaths and
  // roofs from flickering against each other.
  useFrame(() => {
    const dist = controls ? camera.position.distanceTo(controls.target) : 500
    const near = THREE.MathUtils.clamp(Math.min(dist * 0.02, (camera.position.y - 110) * 0.6), 1, 60)
    if (Math.abs(near - camera.near) > camera.near * 0.05) {
      camera.near = near
      camera.updateProjectionMatrix()
    }
  })
  useFrame((_, dt) => {
    const f = fly.current
    if (!f || !controls) return
    f.t = Math.min(1, f.t + dt / 2.4)
    const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2
    camera.position.lerpVectors(f.fromPos, f.toPos, e)
    camera.position.y += Math.sin(e * Math.PI) * Math.min(900, f.fromPos.distanceTo(f.toPos) * 0.35)
    controls.target.lerpVectors(f.fromTarget, f.toTarget, e)
    controls.update()
    if (f.t >= 1) fly.current = null
  })
  return null
}

// Atlas: Google-Maps-style camera commands: zoom, rotate, face north, tilt (2D / 3D).
// Also keeps the compass needle pointing the right way.
export function ViewCommands({ cmd, compassRef }) {
  const { camera, controls } = useThree()
  const anim = useRef(null)
  useLayoutEffect(() => {
    if (!cmd || !controls) return
    const target = controls.target
    const sph = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target))
    if (cmd.type === 'in') sph.radius = Math.max(controls.minDistance, sph.radius * 0.6)
    else if (cmd.type === 'out') sph.radius = Math.min(controls.maxDistance, sph.radius / 0.6)
    else if (cmd.type === 'top') sph.phi = 0.0001
    else if (cmd.type === 'tilt') sph.phi = 0.95
    else if (cmd.type === 'rotL') sph.theta -= Math.PI / 6
    else if (cmd.type === 'rotR') sph.theta += Math.PI / 6
    else if (cmd.type === 'north') sph.theta = 0
    sph.makeSafe()
    anim.current = { t: 0, from: camera.position.clone(), to: target.clone().add(new THREE.Vector3().setFromSpherical(sph)) }
  }, [cmd, camera, controls])
  useFrame((_, dt) => {
    const a = anim.current
    if (a && controls) {
      a.t = Math.min(1, a.t + dt / 0.55)
      camera.position.lerpVectors(a.from, a.to, 1 - (1 - a.t) ** 3)
      controls.update()
      if (a.t >= 1) anim.current = null
    }
    if (compassRef?.current && controls) compassRef.current.style.transform = `rotate(${(-controls.getAzimuthalAngle() * 180) / Math.PI}deg)`
  })
  return null
}

// Atlas: walk through. Stand at street level where the map is centred; drag to look,
// W A S D / arrow keys or the on-screen pad to move, Esc to leave. `input` carries pad presses.
export function WalkRig({ active, input }) {
  const { camera, controls, gl } = useThree()
  const st = useRef({ yaw: 0, pitch: 0, keys: new Set(), drag: null })
  useEffect(() => {
    if (!active || !controls) return
    const s = st.current
    const saved = { pos: camera.position.clone(), target: controls.target.clone() }
    const fwd = controls.target.clone().sub(camera.position)
    s.yaw = Math.atan2(fwd.x, fwd.z)
    s.pitch = 0
    s.keys.clear()
    controls.enabled = false
    camera.position.set(controls.target.x, 1.8, controls.target.z)
    const apply = () => camera.rotation.set(s.pitch, s.yaw + Math.PI, 0, 'YXZ')
    apply()
    const el = gl.domElement
    const down = (e) => { s.drag = { x: e.clientX, y: e.clientY }; el.setPointerCapture?.(e.pointerId) }
    const move = (e) => {
      if (!s.drag) return
      s.yaw += (e.clientX - s.drag.x) * 0.004
      s.pitch = THREE.MathUtils.clamp(s.pitch + (e.clientY - s.drag.y) * 0.003, -1.2, 1.2)
      s.drag = { x: e.clientX, y: e.clientY }
      apply()
    }
    const up = () => { s.drag = null }
    const kd = (e) => s.keys.add(e.key.toLowerCase())
    const ku = (e) => s.keys.delete(e.key.toLowerCase())
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
      controls.enabled = true
      camera.rotation.set(0, 0, 0)
      camera.position.copy(saved.pos)
      controls.target.copy(saved.target)
      controls.update()
    }
  }, [active, controls, camera, gl])
  useFrame((_, dt) => {
    if (!active) return
    const s = st.current
    const k = s.keys
    const pad = input?.current ?? { f: 0, s: 0, t: 0 }
    const f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) + pad.f
    const side = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0) + pad.s
    const turn = (k.has('arrowleft') || k.has('q') ? 1 : 0) - (k.has('arrowright') || k.has('e') ? 1 : 0) + pad.t
    const speed = (k.has('shift') ? 22 : 7) * dt
    s.yaw += turn * 1.4 * dt
    const sin = Math.sin(s.yaw), cos = Math.cos(s.yaw)
    camera.position.x += (sin * f - cos * side) * speed
    camera.position.z += (cos * f + sin * side) * speed
    camera.position.y = 1.8
    camera.rotation.set(s.pitch, s.yaw + Math.PI, 0, 'YXZ')
  })
  return null
}
