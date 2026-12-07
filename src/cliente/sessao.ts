import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Vinculo } from '../shared/tipos'
import { erroDeLoginNoEndereco, semErroDeLogin } from '../shared/erroLogin'
import { escolherVinculo } from '../shared/vinculos'
import { desativarAvisos } from './avisos'
import { usarDados, type Dados, type DadosSessao } from './dados'
import { definirPerfilDemo, PESSOAS_DEMO } from './dadosDemo'
import { MODO_DEMO, type PerfilId } from './demo'
import { obterCliente } from './supabase'

export type Usuario = { id: string; email: string }

export type Sessao = {
  usuario: Usuario | null
  vinculos: Vinculo[]
  vinculoAtivo: Vinculo | null
  /** Troca a igreja ativa (id da igreja) e lembra a escolha neste aparelho. */
  trocarIgreja: (igrejaId: string) => void
  dono: boolean
  sair: () => Promise<void>
  carregando: boolean
  erro: string | null
  entrar: () => Promise<void>
  /** Só no modo demonstração: o perfil escolhido no seletor. */
  perfilDemo: PerfilId | null
  trocarPerfilDemo: (perfil: PerfilId) => void
}

const CHAVE_IGREJA = 'checkin.igrejaId'

function lerIgrejaLembrada(): string | null {
  try {
    return window.localStorage.getItem(CHAVE_IGREJA)
  } catch {
    return null
  }
}

function lembrarIgreja(id: string): void {
  try {
    window.localStorage.setItem(CHAVE_IGREJA, id)
  } catch {
    // navegador sem armazenamento: a escolha vale só até recarregar
  }
}

/**
 * Sair: antes de encerrar a sessão, desliga os avisos deste aparelho (ainda logado, para o banco aceitar),
 * para quem saiu não continuar recebendo escala num celular compartilhado. Falha ao desligar (sem rede,
 * sem suporte) não impede de sair.
 */
export async function encerrarSessao(dados: Pick<Dados, 'salvarInscricaoPush' | 'removerInscricaoPush'>, sairDoSupabase: () => Promise<void>): Promise<void> {
  try {
    await desativarAvisos(dados)
  } catch {
    // o aparelho pode seguir assinado; a próxima pessoa que entrar assume a assinatura
  }
  await sairDoSupabase()
}

/** Lê o motivo de um login que falhou (devolvido no endereço) e limpa o endereço para ele não reaparecer. */
function lerErroDeLogin(): string | null {
  if (MODO_DEMO || typeof window === 'undefined') return null
  const mensagem = erroDeLoginNoEndereco(window.location.href)
  if (mensagem) {
    try {
      window.history.replaceState(null, '', semErroDeLogin(window.location.href))
    } catch {
      // sem acesso ao histórico: a mensagem aparece de novo se a pessoa recarregar
    }
  }
  return mensagem
}

const ContextoSessao = createContext<Sessao | null>(null)

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const dados = usarDados()
  const [usuarioReal, setUsuarioReal] = useState<Usuario | null>(null)
  const [autenticando, setAutenticando] = useState(!MODO_DEMO)
  const [perfilDemo, setPerfilDemo] = useState<PerfilId>('admin')
  const [carga, setCarga] = useState<DadosSessao | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [erroLogin, setErroLogin] = useState<string | null>(lerErroDeLogin)
  const [igrejaId, setIgrejaId] = useState<string | null>(lerIgrejaLembrada)

  // Login real: acompanha a sessão do Supabase (inclui o retorno do Google).
  useEffect(() => {
    if (MODO_DEMO) return
    const cliente = obterCliente()
    const mapear = (s: { user: { id: string; email?: string } } | null): Usuario | null =>
      s ? { id: s.user.id, email: s.user.email ?? '' } : null
    const manter = (novo: Usuario | null) => setUsuarioReal((atual) => (atual?.id === novo?.id ? atual : novo))
    void cliente.auth.getSession().then(({ data }) => {
      manter(mapear(data.session))
      setAutenticando(false)
    })
    const { data } = cliente.auth.onAuthStateChange((_evento, sessao) => manter(mapear(sessao)))
    return () => data.subscription.unsubscribe()
  }, [])

  const usuario = useMemo<Usuario | null>(() => {
    if (!MODO_DEMO) return usuarioReal
    const pessoa = PESSOAS_DEMO[perfilDemo]
    return { id: pessoa.id, email: pessoa.email }
  }, [usuarioReal, perfilDemo])

  // Depois do login: liga o e-mail aos vínculos e carrega igrejas, perfil e se é dono.
  const usuarioId = usuario?.id ?? null
  useEffect(() => {
    setCarga(null)
    setErro(null)
    if (!usuarioId) return
    let cancelado = false
    if (MODO_DEMO) definirPerfilDemo(perfilDemo)
    dados
      .carregarSessao()
      .then((c) => !cancelado && setCarga(c))
      .catch((e: unknown) => !cancelado && setErro(e instanceof Error ? e.message : 'Falha ao carregar a sessão'))
    return () => {
      cancelado = true
    }
  }, [usuarioId, perfilDemo, dados])

  const vinculos = carga?.vinculos ?? []
  const vinculoAtivo = useMemo(() => escolherVinculo(vinculos, igrejaId), [vinculos, igrejaId])

  const trocarIgreja = useCallback((id: string) => {
    setIgrejaId(id)
    lembrarIgreja(id)
  }, [])

  const sair = useCallback(async () => {
    await encerrarSessao(dados, async () => {
      if (MODO_DEMO) return
      await obterCliente().auth.signOut()
      setUsuarioReal(null)
    })
  }, [dados])

  const entrar = useCallback(async () => {
    setErroLogin(null)
    const { error } = await obterCliente().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    if (error) setErroLogin(`Não foi possível abrir a entrada com o Google. Motivo informado: ${error.message}`)
  }, [])

  const valor: Sessao = {
    usuario,
    vinculos,
    vinculoAtivo,
    trocarIgreja,
    dono: carga?.dono ?? false,
    sair,
    carregando: autenticando || (usuario !== null && carga === null && erro === null),
    erro: erro ?? (usuario ? null : erroLogin),
    entrar,
    perfilDemo: MODO_DEMO ? perfilDemo : null,
    trocarPerfilDemo: setPerfilDemo,
  }
  return createElement(ContextoSessao.Provider, { value: valor }, children)
}

export function usarSessao(): Sessao {
  const s = useContext(ContextoSessao)
  if (!s) throw new Error('usarSessao fora do ProvedorSessao')
  return s
}
