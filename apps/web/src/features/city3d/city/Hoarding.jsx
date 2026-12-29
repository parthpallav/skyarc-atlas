/* eslint-disable */
// Atlas addition. A hoarding marker that always faces the viewer and stays the same size on screen.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CanvasTexture, SRGBColorSpace, Vector3 } from 'three'
import ScreenLabel from './ScreenLabel.jsx'
import { sightLabelSpec } from '@/lib/screen-label'
import { POLES, hoardingTag, markerCanvas, markerHeight, markerScale, resolvePoleKind } from '@/lib/hoarding'
import { createIconCanvas } from '@/lib/hoarding-icon'
import { boardFaces, startBoard } from '@/lib/board-player'

const spot = new Vector3()

function useIconTexture({ id, kind, faces, frame, highlight, size }) {
  const invalidate = useThree((s) => s.invalidate)
  const texture = useMemo(() => {
    const t = new CanvasTexture(createIconCanvas(kind))
    t.colorSpace = SRGBColorSpace
    t.anisotropy = 4
    return t
  }, [kind])
  const facesKey = faces.map((f) => f.map((s) => `${s.src.slice(-16)}${s.seconds}${s.fit}${s.media?.id ?? ''}`).join()).join('|')
  useEffect(() => startBoard(texture.image, {
    id, kind, faces, frame, highlight, size: () => size.current,
    onPaint: () => { texture.needsUpdate = true; invalidate() },
  }), [id, kind, facesKey, frame, highlight, texture, invalidate, size])
  useEffect(() => () => texture.dispose(), [texture])
  return texture
}

export default function Hoarding({ pos, logos = [], logoFit, screens, label, number, labelClass, frame = '#23262d', highlight, active, onClick, widthFt, heightFt, faces, iconKind }) {
  const kind = resolvePoleKind(iconKind, widthFt, heightFt, faces)
  const layout = markerCanvas(kind)
  const id = useId()
  const size = useRef(0)
  const texture = useIconTexture({ id, kind, faces: boardFaces(kind, { screens, logos, fit: logoFit }), frame, highlight, size })
  const [hovered, setHovered] = useState(false)
  const gl = useThree((s) => s.gl)
  const viewHeight = useThree((s) => s.size.height)
  const fov = useThree((s) => s.camera.fov)
  const hover = (on) => {
    setHovered(on)
    gl.domElement.style.cursor = on ? 'pointer' : ''
  }
  // With size attenuation off, a sprite's scale is a share of the view height, whatever the distance.
  // Real size against the roads, in pixels. Kept in state so it re-renders only when it changes.
  const [tall, setTall] = useState(52)
  useFrame(({ camera }) => {
    spot.set(pos[0], 2, pos[1])
    const perPixel = (2 * camera.position.distanceTo(spot) * Math.tan((camera.fov * Math.PI) / 360)) / viewHeight
    const next = Math.round(markerHeight(perPixel, POLES[kind].metres, viewHeight) * markerScale(kind))
    if (next !== tall) setTall(next)
  })
  const height = tall * (hovered || active ? 1.15 : 1)
  // With size attenuation off, a sprite's scale is a share of the view height, whatever the distance.
  // A board off screen should not take one of the moving places.
  size.current = active ? Infinity : height
  const unit = (2 * Math.tan((fov * Math.PI) / 360) * height) / viewHeight
  const tag = hoardingTag({ name: label, number: number ?? null, hovered, active })
  return (
    <group position={[pos[0], 2, pos[1]]}>
      <sprite center={layout.anchor} scale={[(unit * layout.width) / layout.height, unit, 1]} renderOrder={hovered || active ? 12 : 10}
        onClick={(e) => (e.stopPropagation(), onClick?.())}
        onPointerOver={(e) => (e.stopPropagation(), hover(true))} onPointerOut={() => hover(false)}>
        {/* Drawn over buildings so a site is never hidden; not tone mapped, so brand colours stay true. */}
        <spriteMaterial map={texture} sizeAttenuation={false} depthTest={false} depthWrite={false} transparent toneMapped={false} />
      </sprite>
      {tag && <ScreenLabel position={[0, 0, 0]} offsetY={Math.round(height) + 8} zIndexRange={hovered ? [30, 25] : [20, 10]} spec={sightLabelSpec({ ...tag, active, labelClass })} onClick={onClick} />}
    </group>
  )
}
