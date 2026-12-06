// Regra do check-in no servidor. Sem dependência de navegador nem de Supabase: a função Netlify
// (netlify/functions/checkin.ts) só liga esta lógica ao banco real e ao token do pedido.
import { avaliarEntrada, avaliarSaida } from '../shared/checkin'
import {
  PRECISAO_MAXIMA_LEITURA_M,
  type CodigoErroCheckin,
  type RespostaEntrada,
  type RespostaSaida,
  type SituacaoToqueEntrada,
  type SituacaoToqueSaida,
  type TipoToque,
} from '../shared/checkinApi'
import type { Regras } from '../shared/regras'
import { VERSAO_TERMO } from '../shared/termo'
import type { SituacaoEntrada, SituacaoSaida } from '../shared/tipos'

/** O que a decisão precisa saber do item. */
export type ItemParaCheckin = {
  id: string
  igrejaId: string
  vinculoUsuarioId: string | null
  vinculoAtivo: boolean
  igrejaAtiva: boolean
  inicio: Date
  fim: Date
  entrada: SituacaoEntrada
  saida: SituacaoSaida
  local: { lat: number; lng: number; raioM: number }
}

/** Porta do banco. bancoSupabase é a real (chave de serviço); bancoMemoria serve aos testes. */
export interface Banco {
  carregarItem(itemId: string): Promise<ItemParaCheckin | null>
  /** Regras da igreja, ou REGRAS_PADRAO quando ela não gravou nenhuma. */
  carregarRegras(igrejaId: string): Promise<Regras>
  /** Há aceite não revogado desta versão do termo, deste usuário, nesta igreja? */
  termoVigente(usuarioId: string, igrejaId: string, versao: string): Promise<boolean>
  /**
   * Gravação atômica: muda a entrada só se ela ainda é aguardando ou fora_do_local e, só então,
   * acrescenta o registro. Devolve se teve efeito. Nunca recebe coordenadas: só a situação, a hora e, apenas
   * em fora_do_local, a distância aproximada (nula nos demais casos).
   */
  aplicarEntrada(e: { itemId: string; situacao: SituacaoToqueEntrada; em: Date; distanciaM: number | null }): Promise<boolean>
  /** Gravação atômica: muda a saída só se ela é aguardando e houve entrada; devolve se teve efeito. */
  aplicarSaida(e: { itemId: string; situacao: SituacaoToqueSaida; em: Date }): Promise<boolean>
}

export type EntradaCheckin = {
  usuarioId: string
  itemId: string
  tipo: TipoToque
  lat?: number
  lng?: number
  precisaoM?: number
  agora: Date
}

export type Resultado =
  | { status: 200; corpo: RespostaEntrada | RespostaSaida }
  | { status: 400 | 401 | 403 | 404 | 405 | 409; corpo: { erro: CodigoErroCheckin | 'metodo_nao_permitido' } }

const falha = (status: 400 | 401 | 403 | 404 | 409, erro: CodigoErroCheckin): Resultado => ({ status, corpo: { erro } })

const numero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/**
 * Valida a leitura de entrada; devolve nulo quando é inválida. A leitura só serve para calcular a distância
 * neste pedido: não é gravada, não é devolvida e nunca vai para log.
 */
function lerLeitura(e: EntradaCheckin): { lat: number; lng: number; precisaoM: number } | null {
  const { lat, lng, precisaoM } = e
  if (!numero(lat) || lat < -90 || lat > 90) return null
  if (!numero(lng) || lng < -180 || lng > 180) return null
  if (!numero(precisaoM) || precisaoM < 0) return null
  return { lat, lng, precisaoM: Math.min(precisaoM, PRECISAO_MAXIMA_LEITURA_M) }
}

/**
 * Decide e grava um toque. A ordem das verificações é parte do contrato:
 * leitura inválida, item inexistente, item de outra pessoa, sem termo (só na entrada), e só então as regras.
 * Os campos são conferidos um a um porque vêm de um corpo JSON não confiável.
 */
export async function registrarCheckin(banco: Banco, e: EntradaCheckin): Promise<Resultado> {
  if (typeof e.itemId !== 'string' || e.itemId.length === 0 || e.itemId.length > 100) return falha(400, 'leitura_invalida')
  if (e.tipo !== 'entrada' && e.tipo !== 'saida') return falha(400, 'leitura_invalida')
  // a saída não usa localização: o que vier é ignorado e nada é validado nem guardado
  const leitura = e.tipo === 'entrada' ? lerLeitura(e) : null
  if (e.tipo === 'entrada' && !leitura) return falha(400, 'leitura_invalida')

  const item = await banco.carregarItem(e.itemId)
  if (!item) return falha(404, 'item_inexistente')
  if (item.vinculoUsuarioId !== e.usuarioId || !item.vinculoAtivo || !item.igrejaAtiva) return falha(403, 'item_de_outra_pessoa')

  // check-out não lê localização: não depende do termo, e quem revogou depois da entrada ainda consegue encerrar
  if (e.tipo === 'saida') {
    const r = avaliarSaida({ agora: e.agora, fim: item.fim, entrada: item.entrada, atual: item.saida })
    if ('erro' in r) return falha(409, r.erro)
    const gravou = await banco.aplicarSaida({ itemId: item.id, situacao: r.situacao, em: e.agora })
    if (!gravou) return falha(409, 'ja_registrado')
    return { status: 200, corpo: { situacao: r.situacao } }
  }

  if (!(await banco.termoVigente(e.usuarioId, item.igrejaId, VERSAO_TERMO))) return falha(403, 'sem_termo')
  const regras = await banco.carregarRegras(item.igrejaId)
  const r = avaliarEntrada({ agora: e.agora, inicio: item.inicio, fim: item.fim, regras, local: item.local, leitura: leitura!, atual: item.entrada })
  if ('erro' in r) return falha(409, r.erro)
  const situacao = r.situacao as SituacaoToqueEntrada
  // a leitura acaba aqui: o banco recebe só a situação, a hora e, de quem ainda não chegou, a distância aproximada
  const distanciaM = situacao === 'fora_do_local' ? r.distanciaM : null
  const gravou = await banco.aplicarEntrada({ itemId: item.id, situacao, em: e.agora, distanciaM })
  // perdeu a corrida para outro toque do mesmo item
  if (!gravou) return falha(409, 'ja_registrado')
  return { status: 200, corpo: { situacao } }
}

export type Autenticador = (req: Request) => Promise<{ usuarioId: string; email: string }>

export const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } })

/** Tudo o que a função HTTP faz: método, token, corpo e a regra. O id do usuário vem só do token. */
export async function tratarPedido(req: Request, deps: { banco: Banco; autenticar: Autenticador; agora: () => Date }): Promise<Response> {
  if (req.method !== 'POST') return json(405, { erro: 'metodo_nao_permitido' })
  let usuarioId: string
  try {
    usuarioId = (await deps.autenticar(req)).usuarioId
  } catch {
    return json(401, { erro: 'nao_autenticado' })
  }
  let corpo: unknown
  try {
    corpo = JSON.parse(await req.text())
  } catch {
    return json(400, { erro: 'leitura_invalida' })
  }
  if (typeof corpo !== 'object' || corpo === null || Array.isArray(corpo)) return json(400, { erro: 'leitura_invalida' })
  const c = corpo as Record<string, unknown>
  const r = await registrarCheckin(deps.banco, {
    usuarioId,
    itemId: c.itemId as string,
    tipo: c.tipo as TipoToque,
    lat: c.lat as number | undefined,
    lng: c.lng as number | undefined,
    precisaoM: c.precisaoM as number | undefined,
    agora: deps.agora(),
  })
  return json(r.status, r.corpo)
}
