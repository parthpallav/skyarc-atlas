/* eslint-disable */
// From github.com/maruakshay/rajkot (MIT, Akshay Maru). See ../NOTICE.md.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { hydrateBase, hydrateFull, fromLatLon } from './city/geometry.js'
import Scene from './city/Scene.jsx'
import Overlay from './Overlay.jsx'
import MapButtons from './MapButtons.jsx'
import Search from './Search.jsx'
import { useTraffic } from './traffic.js'
import { SIGHTS, sightPos } from './sights.js'
import { Q, markStable } from './quality.js'

/** The city built on an earlier visit, so coming back to the map does not rebuild it. */
let builtCity = null

export default function CityApp({ sites = [], highlightIds = [], activeSiteId = null, onSelectSite, hideOverlay = false, theme, places = [], activePlaceId = null, onSelectPlace }) {
  const [error, setError] = useState(null)
  const [override, setOverride] = useState('live')
  const [timeMode, setTimeMode] = useState('now')
  // Admin can fix the lighting; 'auto' follows the real clock.
  useEffect(() => { if (theme?.sky) setTimeMode(theme.sky === 'auto' ? 'now' : theme.sky) }, [theme?.sky])
  const [showTraffic, setShowTraffic] = useState(true)
  const [showTransit, setShowTransit] = useState(true)
  const [showBuildings, setShowBuildings] = useState(true)
  const [showSatellite, setShowSatellite] = useState(!Q.lite) // phones: off until turned on
  const [hover, setHover] = useState(null)
  const [activeSight, setActiveSight] = useState(null)
  const [focus, setFocus] = useState(null)
  const [viewCmd, setViewCmd] = useState(null)
  const [topView, setTopView] = useState(false)
  const [walk, setWalk] = useState(false)
  const compassRef = useRef(null)
  const walkInput = useRef({ f: 0, s: 0, t: 0 })
  const walkNameRef = useRef(null)
  useEffect(() => { if (focus) setWalk(false) }, [focus])
  const sendView = (type) => setViewCmd({ type, key: Date.now() })
  const toggleTop = () => { sendView(topView ? 'tilt' : 'top'); setTopView((v) => !v) }
  const [searchPin, setSearchPin] = useState(null)

  const [city, setCity] = useState(() => (builtCity ? hydrateFull({ ...builtCity.full }, hydrateBase({ ...builtCity.base })) : null))
  const [progress, setProgress] = useState('Building Rajkot…')
  useEffect(() => {
    if (builtCity) return
    const worker = new Worker(new URL('./city/worker.js', import.meta.url), { type: 'module' })
    let base = null
    let rawBase = null
    worker.onmessage = ({ data }) => {
      if (data.progress) setProgress(data.progress)
      else if (data.error) setError(data.error)
      else if (data.city) {
        if (data.phase === 'base') {
          rawBase = { ...data.city } // hydrating rewrites the object, so keep the original
          base = hydrateBase(data.city)
          setCity(base)
          setProgress('Loading buildings…')
        } else {
          // Kept for the next visit. Not on phones, where the memory is needed.
          if (!Q.lite) builtCity = { base: rawBase, full: { ...data.city } }
          setCity(hydrateFull(data.city, base))
          worker.terminate()
        }
      }
    }
    worker.postMessage({ base: new URL('/city3d/', location.href).href, lite: Q.lite, radius: Q.radius })
    return () => worker.terminate()
  }, [])

  // the full city has run for 15 s without the browser killing the page: clear the crash flag
  const full = city && !city.loading
  useEffect(() => {
    if (!full) return
    const id = setTimeout(markStable, 15000)
    return () => clearTimeout(id)
  }, [full])

  // The GPU dropped the page (out of graphics memory): say so instead of a blank screen
  const [lost, setLost] = useState(false)
  const onCreated = useCallback(({ gl }) => {
    gl.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      setLost(true)
    })
  }, [])

  const traffic = useTraffic(city, override)

  // Fly to a named place when it is picked in the list or on the map.
  useEffect(() => {
    if (!city || !activePlaceId) return
    const place = places.find((p) => p.id === activePlaceId)
    if (!place) return
    setActiveSight(null)
    setFocus({ p: fromLatLon(city.center, place.latitude, place.longitude), zoom: 0.45, key: Date.now() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlaceId, city])

  // Fly to a site when it is picked in the Atlas site list or on the map.
  useEffect(() => {
    if (!city || !activeSiteId) return
    const site = sites.find((s) => s.id === activeSiteId)
    if (!site) return
    setActiveSight(null)
    setFocus({ p: fromLatLon(city.center, site.latitude, site.longitude), zoom: 0.45, key: Date.now() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSiteId, city])

  const selectSight = useCallback(
    (i) => {
      setActiveSight(i)
      if (i != null && city) setFocus({ p: sightPos(city.center, SIGHTS[i]), key: Date.now() })
    },
    [city],
  )
  // Our own sites and named places are searchable too (they never leave the browser).
  const searchExtra = useMemo(
    () => [
      ...places.map((p) => ({ name: p.name, short: p.name, kind: 'Place', placeId: p.id, lat: p.latitude, lon: p.longitude, hay: `${p.name} ${p.nameLocal || ''} place`.toLowerCase() })),
      ...sites.map((s) => ({ name: s.name, short: s.name, kind: 'Our site', siteId: s.id, lat: s.latitude, lon: s.longitude, hay: `${s.name} our site`.toLowerCase() })),
    ],
    [places, sites],
  )
  const pickSearch = useCallback((res) => {
    setSearchPin(res)
    if (res) {
      setActiveSight(null)
      setFocus({ p: res.p, zoom: 0.8, key: Date.now() })
    }
  }, [])

  return (
    <div className={'rk3d' + (hideOverlay ? ' slim' : '')}>
      {city ? (
        <Canvas
          shadows={Q.shadows}
          gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
          camera={{ position: [520, 430, 820], fov: 42, near: 3, far: 16000 }}
          dpr={Q.dpr}
          onCreated={onCreated}
        >
          <Suspense fallback={null}>
            <Scene
              city={city}
              traffic={traffic}
              onHover={setHover}
              activeSight={activeSight}
              onSelectSight={selectSight}
              focus={focus}
              searchPin={searchPin}
              sites={sites}
              highlightIds={highlightIds}
              activeSiteId={activeSiteId}
              onSelectSite={onSelectSite}
              theme={theme}
              places={places}
              activePlaceId={activePlaceId}
              onSelectPlace={onSelectPlace}
              viewCmd={viewCmd}
              compassRef={compassRef}
              walk={walk}
              walkInput={walkInput}
              walkNameRef={walkNameRef}
              timeMode={timeMode}
              showTraffic={showTraffic}
              showTransit={showTransit}
              showBuildings={showBuildings}
              showSatellite={showSatellite}
            />
          </Suspense>
        </Canvas>
      ) : (
        <div className="loading">{error || progress}</div>
      )}
      {city?.loading && <div className="loading-pill">{progress}</div>}
      {lost && (
        <div className="lost">
          <p>Your device ran out of graphics memory.</p>
          <button
            onClick={() => {
              try {
                sessionStorage.setItem('rk-safe', '1') // reload in the lightest mode
              } catch {
                /* ignore */
              }
              location.reload()
            }}
          >
            Reload a lighter city
          </button>
        </div>
      )}
      {city && !city.loading && (
        <MapButtons showBuildings={showBuildings} onToggleBuildings={() => setShowBuildings((v) => !v)} send={sendView} topView={topView} onToggleTop={toggleTop} walk={walk} onWalk={setWalk} compassRef={compassRef} walkInput={walkInput} walkNameRef={walkNameRef} />
      )}
      {hideOverlay && city && !city.loading && (
        <Search
          city={city}
          onPick={pickSearch}
          extra={searchExtra}
          allowOsm={false}
          onPickExtra={(it) => (it.siteId ? onSelectSite?.(it.siteId) : onSelectPlace?.(it.placeId))}
        />
      )}
      {!hideOverlay && <Overlay
        city={city}
        traffic={traffic}
        override={override}
        setOverride={setOverride}
        timeMode={timeMode}
        setTimeMode={setTimeMode}
        showTraffic={showTraffic}
        setShowTraffic={setShowTraffic}
        showTransit={showTransit}
        setShowTransit={setShowTransit}
        showSatellite={showSatellite}
        setShowSatellite={setShowSatellite}
        hover={hover}
        activeSight={activeSight}
        onSelectSight={selectSight}
        searchPin={searchPin}
        onSearch={pickSearch}
      />}
    </div>
  )
}
