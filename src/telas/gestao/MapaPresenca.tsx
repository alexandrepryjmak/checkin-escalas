import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'
import { distanciaMetros } from '../../shared/geo'
import type { Local } from '../../shared/gestao'
import type { Ponto } from '../../shared/tipos'

type Props = {
  nome: string
  local: Local
  ponto: Ponto
  /** Distância registrada pelo servidor; sem ela, calcula pelo ponto. */
  distanciaM: number | null
  onFechar: () => void
}

const formatarMetros = (m: number) => `${m.toLocaleString('pt-BR')} m`

/**
 * Janela com o mapa: o local, o círculo do raio e o ponto informado por quem tentou o check-in de longe.
 * Só é aberta quando o banco entregou o ponto; as coordenadas ficam apenas no mapa, nunca no texto da página.
 */
export default function MapaPresenca({ nome, local, ponto, distanciaM, onFechar }: Props) {
  const recipiente = useRef<HTMLDivElement>(null)
  const fechar = useRef<HTMLButtonElement>(null)
  const aoFechar = useRef(onFechar)
  aoFechar.current = onFechar
  const distancia = distanciaM ?? Math.round(distanciaMetros(local, ponto))

  useEffect(() => {
    fechar.current?.focus()
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') aoFechar.current()
    }
    document.addEventListener('keydown', aoTeclar)
    return () => document.removeEventListener('keydown', aoTeclar)
  }, [])

  useEffect(() => {
    if (!recipiente.current) return
    const centro: [number, number] = [local.lat, local.lng]
    const onde: [number, number] = [ponto.lat, ponto.lng]
    const mapa = L.map(recipiente.current, { center: centro, zoom: 16 })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; Colaboradores do <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(mapa)
    const circulo = L.circle(centro, { radius: Math.max(local.raioM, 1), color: '#1f4e8c', weight: 2, fillOpacity: 0.15 }).addTo(mapa)
    L.circleMarker(centro, { radius: 5, color: '#1f4e8c', fillColor: '#1f4e8c', fillOpacity: 1 }).addTo(mapa)
    L.polyline([centro, onde], { color: '#a32020', weight: 2, dashArray: '6 6' }).addTo(mapa)
    const reportado = L.circleMarker(onde, { radius: 8, color: '#a32020', fillColor: '#a32020', fillOpacity: 1 }).addTo(mapa)
    mapa.fitBounds(L.featureGroup([circulo, reportado]).getBounds().pad(0.3))
    return () => {
      mapa.remove()
    }
  }, [local, ponto])

  return (
    <div className="janela-fundo" onClick={onFechar}>
      <div className="janela" role="dialog" aria-modal="true" aria-label={`Mapa de ${nome}`} onClick={(e) => e.stopPropagation()}>
        <h3>{nome}</h3>
        <p>
          <strong>Está a {formatarMetros(distancia)} do local</strong> ({local.nome}, raio de {formatarMetros(local.raioM)}).
        </p>
        <div ref={recipiente} className="mapa" role="application" aria-label={`Mapa com ${local.nome} e o ponto informado por ${nome}`} />
        <p className="ajuda">Círculo azul: o local e o raio. Ponto vermelho: onde a pessoa estava ao tentar o check-in.</p>
        <button ref={fechar} type="button" className="botao botao-primario" onClick={onFechar}>Fechar mapa</button>
      </div>
    </div>
  )
}
