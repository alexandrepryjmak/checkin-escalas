import { createContext, createElement, useContext, type ReactNode } from 'react'
import type { Vinculo } from '../shared/tipos'
import { MODO_DEMO } from './demo'
import { dadosDemo } from './dadosDemo'
import { dadosSupabase } from './dadosSupabase'

export type DadosSessao = { vinculos: Vinculo[]; dono: boolean }

/**
 * Porta de dados do app. As telas só conhecem esta interface:
 * dadosSupabase é a real, dadosDemo guarda tudo em memória.
 */
export interface Dados {
  /** Vínculos da sessão (já ligados pelo e-mail) e se a pessoa é dona da plataforma. */
  carregarSessao(): Promise<DadosSessao>
  /** Há aceite da versão atual do termo, não revogado, nesta igreja? */
  termoAceito(igrejaId: string): Promise<boolean>
  aceitarTermo(igrejaId: string): Promise<void>
  revogarTermo(igrejaId: string): Promise<void>
}

const ContextoDados = createContext<Dados | null>(null)

export function ProvedorDados({ dados, children }: { dados?: Dados; children: ReactNode }) {
  const valor = dados ?? (MODO_DEMO ? dadosDemo : dadosSupabase)
  return createElement(ContextoDados.Provider, { value: valor }, children)
}

export function usarDados(): Dados {
  const dados = useContext(ContextoDados)
  if (!dados) throw new Error('usarDados fora do ProvedorDados')
  return dados
}
