/* eslint-disable */
// Atlas addition. A label that follows a point in the 3D scene. It replaces drei's <Html>,
// which made a second React root per label and crashed when torn down (see src/lib/screen-label.ts).
import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3 } from 'three'
import { buildLabelNode, labelZIndex, screenPosition } from '@/lib/screen-label'

const objectPos = new Vector3()
const cameraPos = new Vector3()
const cameraDir = new Vector3()
const EPS = 0.001

/**
 * @param {{ position: [number, number, number], zIndexRange: [number, number], spec: import('@/lib/screen-label').LabelSpec, onClick?: () => void }} props
 */
export default function ScreenLabel({ position, zIndexRange, spec, onClick, offsetY = 0 }) {
  const { gl, camera, size, events } = useThree()
  const group = useRef(null)
  const box = useRef(null)
  const last = useRef({ x: NaN, y: NaN, zoom: NaN, visible: true })
  const clickRef = useRef(onClick)
  useEffect(() => {
    clickRef.current = onClick
  }, [onClick])

  const specKey = JSON.stringify(spec)
  useEffect(() => {
    const target = events.connected || gl.domElement.parentNode
    if (!target) return undefined
    const wrapper = document.createElement('div')
    wrapper.style.cssText = 'position:absolute;top:0;left:0;transform-origin:0 0;'
    const inner = document.createElement('div')
    inner.style.cssText = `position:absolute;transform:translate3d(-50%,calc(-50% - ${offsetY}px),0);`
    const node = buildLabelNode(spec, document)
    node.addEventListener('click', () => clickRef.current?.())
    inner.appendChild(node)
    wrapper.appendChild(inner)
    target.appendChild(wrapper)
    box.current = wrapper
    last.current = { x: NaN, y: NaN, zoom: NaN, visible: true }
    return () => {
      // remove() is a no-op when the label is already gone, so teardown order cannot throw.
      wrapper.remove()
      if (box.current === wrapper) box.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specKey, offsetY, gl, events.connected])

  useFrame(() => {
    const el = box.current
    const g = group.current
    if (!el || !g) return
    camera.updateMatrixWorld()
    g.updateWorldMatrix(true, false)
    objectPos.setFromMatrixPosition(g.matrixWorld).project(camera)
    const [x, y] = screenPosition(objectPos.x, objectPos.y, size.width, size.height)
    const prev = last.current
    if (Math.abs(prev.x - x) <= EPS && Math.abs(prev.y - y) <= EPS && Math.abs(prev.zoom - camera.zoom) <= EPS) return

    objectPos.setFromMatrixPosition(g.matrixWorld)
    cameraPos.setFromMatrixPosition(camera.matrixWorld)
    const distance = objectPos.distanceTo(cameraPos)
    const behind = objectPos.sub(cameraPos).angleTo(camera.getWorldDirection(cameraDir)) > Math.PI / 2
    if (behind === prev.visible) el.style.display = behind ? 'none' : 'block'
    el.style.zIndex = String(labelZIndex(distance, camera.near, camera.far, zIndexRange))
    el.style.transform = `translate3d(${x}px,${y}px,0)`
    last.current = { x, y, zoom: camera.zoom, visible: !behind }
  })

  return <group ref={group} position={position} />
}
