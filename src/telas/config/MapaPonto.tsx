import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'

const CENTRO_INICIAL: [number, number] = [-26.2433, -48.6384]

type Props = {
  lat: number | null
  lng: number | null
  raioM: number | null
  rotulo: string
  onEscolher: (lat: number, lng: number) => void
}

/** Mapa do OpenStreetMap: o toque escolhe o ponto e um círculo mostra o raio. Leaflet direto, sem react-leaflet. */
export function MapaPonto({ lat, lng, raioM, rotulo, onEscolher }: Props) {
  const recipiente = useRef<HTMLDivElement>(null)
  const mapa = useRef<L.Map | null>(null)
  const camadas = useRef<{ ponto: L.CircleMarker; circulo: L.Circle } | null>(null)
  const aoEscolher = useRef(onEscolher)
  aoEscolher.current = onEscolher
  const inicial = useRef({ lat, lng })

  useEffect(() => {
    if (!recipiente.current) return
    const { lat: la, lng: ln } = inicial.current
    const m = L.map(recipiente.current, { center: la !== null && ln !== null ? [la, ln] : CENTRO_INICIAL, zoom: 16 })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; Colaboradores do <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m)
    m.on('click', (e: L.LeafletMouseEvent) => aoEscolher.current(e.latlng.lat, e.latlng.lng))
    mapa.current = m
    return () => {
      m.remove()
      mapa.current = null
      camadas.current = null
    }
  }, [])

  useEffect(() => {
    const m = mapa.current
    if (!m) return
    if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      camadas.current?.ponto.remove()
      camadas.current?.circulo.remove()
      camadas.current = null
      return
    }
    const centro: [number, number] = [lat, lng]
    const raio = raioM !== null && Number.isFinite(raioM) && raioM > 0 ? raioM : 1
    if (!camadas.current) {
      camadas.current = {
        circulo: L.circle(centro, { radius: raio, color: '#333333', weight: 2, fillOpacity: 0.15 }).addTo(m),
        ponto: L.circleMarker(centro, { radius: 6, color: '#333333', fillColor: '#333333', fillOpacity: 1 }).addTo(m),
      }
    } else {
      camadas.current.circulo.setLatLng(centro).setRadius(raio)
      camadas.current.ponto.setLatLng(centro)
    }
    if (!m.getBounds().contains(centro)) m.panTo(centro)
  }, [lat, lng, raioM])

  return <div ref={recipiente} className="mapa" role="application" aria-label={rotulo} />
}
