import { dentroDoRaio, distanciaMetros } from './geo'
import { janela } from './janela'
import type { Regras } from './regras'
import type { Ponto, SituacaoEntrada, SituacaoSaida } from './tipos'

export type EntradaAvaliada = { situacao: SituacaoEntrada; distanciaM: number; guardarCoordenadas: boolean }

export function avaliarEntrada(e: {
  agora: Date
  inicio: Date
  fim: Date
  regras: Regras
  local: Ponto & { raioM: number }
  leitura: Ponto & { precisaoM: number }
  atual: SituacaoEntrada
}): EntradaAvaliada | { erro: 'fora_da_janela' | 'ja_registrado' } {
  if (e.atual === 'presente' || e.atual === 'atrasado') return { erro: 'ja_registrado' }
  if (e.atual === 'sem_resposta') return { erro: 'fora_da_janela' }

  const j = janela(e.inicio, e.fim, e.regras)
  const t = e.agora.getTime()
  if (t < j.abre.getTime() || t > j.fecha.getTime()) return { erro: 'fora_da_janela' }

  const distancia = distanciaMetros(e.local, e.leitura)
  const distanciaM = Math.round(distancia)
  if (!dentroDoRaio(distancia, e.leitura.precisaoM, e.local.raioM)) {
    return { situacao: 'fora_do_local', distanciaM, guardarCoordenadas: true }
  }
  const situacao = t <= j.limiteAtraso.getTime() ? 'presente' : 'atrasado'
  return { situacao, distanciaM, guardarCoordenadas: false }
}

export function avaliarSaida(e: {
  agora: Date
  fim: Date
  entrada: SituacaoEntrada
  atual: SituacaoSaida
}): { situacao: 'confirmada' | 'encerrada_antes' } | { erro: 'sem_entrada' | 'ja_registrado' } {
  if (e.entrada !== 'presente' && e.entrada !== 'atrasado') return { erro: 'sem_entrada' }
  if (e.atual !== 'aguardando') return { erro: 'ja_registrado' }
  return { situacao: e.agora.getTime() < e.fim.getTime() ? 'encerrada_antes' : 'confirmada' }
}
