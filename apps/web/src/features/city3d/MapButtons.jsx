/* eslint-disable */
// Atlas: Google-Maps-style controls for the 3D city (compass, zoom, rotate, 2D/3D, walk through).
import { useEffect } from 'react'
import { Minus, Plus, RotateCcw, RotateCw, PersonStanding, Box, Building2, Map as MapIcon, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, X } from 'lucide-react'

function Hold({ input, field, value, label, children }) {
  const set = (v) => (e) => { e.preventDefault(); input.current[field] = v }
  return (
    <button type="button" aria-label={label} title={label} onPointerDown={set(value)} onPointerUp={set(0)} onPointerLeave={set(0)} onPointerCancel={set(0)}>
      {children}
    </button>
  )
}

// Walk through is switched off for now; flip this to bring the button back.
const WALK_ENABLED = false

export default function MapButtons({ showBuildings, onToggleBuildings, send, topView, onToggleTop, walk, onWalk, compassRef, walkInput, walkNameRef }) {
  useEffect(() => {
    if (!walk) return
    const esc = (e) => e.key === 'Escape' && onWalk(false)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [walk, onWalk])

  if (walk) {
    return (
      <>
        <div className="walk-road" aria-live="polite"><span ref={walkNameRef} /></div>
        <div className="walk-hint" role="status">Click any road to go there · drag to look · W A S D to walk · Esc to leave</div>
        <div className="view-buttons walk" role="group" aria-label="Walk controls">
          <button type="button" className="exit" onClick={() => onWalk(false)} aria-label="Leave walk through"><X size={16} /> Exit walk</button>
          <div className="pad">
            <span />
            <Hold input={walkInput} field="f" value={1} label="Walk forward"><ArrowUp size={18} /></Hold>
            <span />
            <Hold input={walkInput} field="t" value={1} label="Turn left"><ArrowLeft size={18} /></Hold>
            <Hold input={walkInput} field="f" value={-1} label="Walk back"><ArrowDown size={18} /></Hold>
            <Hold input={walkInput} field="t" value={-1} label="Turn right"><ArrowRight size={18} /></Hold>
          </div>
        </div>
      </>
    )
  }
  return (
    <div className="view-buttons" role="group" aria-label="Map controls">
      <button type="button" className="compass" onClick={() => send('north')} aria-label="Face north" title="Face north">
        <svg ref={compassRef} width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
          <polygon points="13,2 18,14 13,12 8,14" fill="#e11d48" />
          <polygon points="13,24 18,14 13,12 8,14" fill="#94a3b8" />
        </svg>
      </button>
      <div className="stack">
        <button type="button" onClick={() => send('in')} aria-label="Zoom in" title="Zoom in"><Plus size={20} /></button>
        <button type="button" onClick={() => send('out')} aria-label="Zoom out" title="Zoom out"><Minus size={20} /></button>
      </div>
      <div className="stack">
        <button type="button" onClick={() => send('rotL')} aria-label="Rotate left" title="Rotate left"><RotateCcw size={18} /></button>
        <button type="button" onClick={() => send('rotR')} aria-label="Rotate right" title="Rotate right"><RotateCw size={18} /></button>
      </div>
      <button type="button" className="txt" onClick={onToggleTop} aria-pressed={topView} title={topView ? 'Back to the 3D view' : 'Look straight down, like a map'}>
        {topView ? <Box size={18} /> : <MapIcon size={18} />}
        <span>{topView ? '3D' : '2D'}</span>
      </button>
      <button type="button" className="txt" onClick={onToggleBuildings} aria-pressed={!showBuildings} aria-label={showBuildings ? 'Hide buildings' : 'Show buildings'} title={showBuildings ? 'Hide buildings' : 'Show buildings'}>
        <Building2 size={18} />
        <span>{showBuildings ? 'Hide' : 'Show'}</span>
      </button>
      {WALK_ENABLED && (
        <button type="button" className="txt walk-btn" onClick={() => onWalk(true)} title="Stand in the street and walk around">
          <PersonStanding size={18} />
          <span>Walk</span>
        </button>
      )}
    </div>
  )
}
