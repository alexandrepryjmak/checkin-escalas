import { useEffect, useMemo, useState } from 'react'
import { usarDados } from '../../../cliente/dados'
import type { Evento } from '../../../shared/escala'
import type { Local, Ministerio, Pessoa } from '../../../shared/gestao'
import { ministeriosAbaixo, type Classificacao, type Estrutura, type Funcao } from '../../../shared/estrutura'
import {
  aplicarFiltros, filtrarTotais, FILTROS_VAZIOS, mesesSoComTotais, periodoDoAtalho, type Atalho, type ContextoFiltros, type Filtros, type TotalMensal,
} from '../../../shared/indicadores'
import { hojeNoFuso, limitesDoPeriodo, validarPeriodo, type PresencaPeriodo } from '../../../shared/painel'
import type { BaseRelatorio, Nomes } from '../../../shared/relatorios'
import { mensagemDeErro, usarCarga } from '../../config/usarCarga'

export type BaseIgreja = {
  fuso: string
  eventos: Evento[]
  locais: Local[]
  ministerios: Ministerio[]
  pessoas: Pessoa[]
  funcoes: Funcao[]
  estrutura: Estrutura
  tiposEvento: Classificacao[]
  tiposEscala: Classificacao[]
}

/** Atalho usado ao abrir as telas: os últimos 12 meses (este e os 11 anteriores). */
export const ATALHO_PADRAO: Atalho = 'ultimos_12_meses'

/**
 * Estado comum do Painel e dos Relatórios: dados da igreja, período, filtros e as leituras do período
 * (itens com RLS e totais mensais). O líder passa os ministérios que lidera: as consultas já pedem só esses,
 * e o banco também filtra. A agregação é toda no cliente, pelas funções puras.
 */
export function usarAnalise(igrejaId: string, ministerioIdsDoLider: string[] | null, opcoes: { registros: boolean }) {
  const dados = usarDados()
  const base = usarCarga<BaseIgreja>(async () => {
    const [fuso, eventos, locais, ministerios, pessoas, funcoes, estrutura, tiposEvento, tiposEscala] = await Promise.all([
      dados.lerFuso(igrejaId),
      dados.listarEventos(igrejaId),
      dados.listarLocais(igrejaId),
      dados.listarMinisterios(igrejaId),
      dados.listarPessoas(igrejaId),
      dados.listarFuncoes(igrejaId),
      dados.listarEstrutura(igrejaId),
      dados.listarTipos(igrejaId, 'evento'),
      dados.listarTipos(igrejaId, 'escala'),
    ])
    return { fuso, eventos, locais, ministerios, pessoas, funcoes, estrutura, tiposEvento, tiposEscala }
  }, `analise:${igrejaId}`)
  const fuso = base.dados?.fuso ?? null

  const [periodoEscolhido, setPeriodo] = useState<{ de: string; ate: string } | null>(null)
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS)
  const [leitura, setLeitura] = useState<{ presenca: PresencaPeriodo; totais: TotalMensal[]; agora: Date } | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const hoje = fuso ? hojeNoFuso(fuso) : null
  const periodo = periodoEscolhido ?? (hoje ? periodoDoAtalho(ATALHO_PADRAO, hoje) : null)
  const erroPeriodo = periodo ? validarPeriodo(periodo.de, periodo.ate) : null
  const registros = opcoes.registros

  useEffect(() => {
    setLeitura(null)
    if (!fuso || !periodo || validarPeriodo(periodo.de, periodo.ate)) return
    let cancelado = false
    const { de, ate } = limitesDoPeriodo(periodo.de, periodo.ate, fuso)
    const escopo = ministerioIdsDoLider ? { ministerioIds: ministerioIdsDoLider } : {}
    Promise.all([
      dados.listarPresenca(igrejaId, de, ate, { registros, ...escopo }),
      dados.listarTotaisMensais(igrejaId, `${periodo.de.slice(0, 7)}-01`, `${periodo.ate.slice(0, 7)}-01`, escopo),
    ])
      .then(([presenca, totais]) => {
        if (cancelado) return
        setLeitura({ presenca, totais, agora: new Date() })
        setErro(null)
      })
      .catch((e: unknown) => !cancelado && setErro(mensagemDeErro(e)))
    return () => {
      cancelado = true
    }
    // periodo é recriado a cada render: as datas identificam o pedido
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dados, igrejaId, fuso, periodo?.de, periodo?.ate, ministerioIdsDoLider, registros])

  const b = base.dados
  const contexto: ContextoFiltros | null = useMemo(
    () =>
      b && {
        unidades: b.estrutura.unidades,
        ministerios: b.ministerios,
        eventos: b.eventos,
        tiposEvento: b.tiposEvento,
        tiposEscala: b.tiposEscala,
        locais: b.locais,
        funcoes: b.funcoes,
      },
    [b],
  )

  const opcoesFiltro = useMemo(() => {
    if (!b) return null
    // o líder só vê nos filtros o que está no escopo dele
    const noEscopo = (id: string) => !ministerioIdsDoLider || ministerioIdsDoLider.includes(id)
    const ministerios = b.ministerios.filter((m) => noEscopo(m.id))
    const unidades = b.estrutura.unidades.filter((u) => !ministerioIdsDoLider || ministeriosAbaixo(b.estrutura.unidades, b.ministerios, [u.id]).some(noEscopo))
    const funcoes = b.funcoes.filter((f) => noEscopo(f.ministerioId))
    const itens = leitura?.presenca.itens ?? []
    const usados = (ids: (string | null | undefined)[]) => new Set(ids.filter((x): x is string => !!x))
    const locaisUsados = usados(itens.map((i) => i.localId))
    const tiposEscalaUsados = usados(itens.map((i) => i.tipoEscalaId))
    const tiposEventoUsados = usados(itens.map((i) => b.eventos.find((e) => e.id === i.eventoId)?.tipoEventoId))
    const doLider = <T extends { id: string }>(lista: T[], usadosAqui: Set<string>, escolhido: string) =>
      ministerioIdsDoLider ? lista.filter((x) => usadosAqui.has(x.id) || x.id === escolhido) : lista
    return {
      unidades,
      ministerios,
      funcoes,
      locais: doLider(b.locais, locaisUsados, filtros.localId),
      tiposEvento: doLider(b.tiposEvento, tiposEventoUsados, filtros.tipoEventoId),
      tiposEscala: doLider(b.tiposEscala, tiposEscalaUsados, filtros.tipoEscalaId),
    }
  }, [b, ministerioIdsDoLider, leitura, filtros.localId, filtros.tipoEventoId, filtros.tipoEscalaId])

  const filtrados = useMemo(() => {
    if (!leitura || !contexto) return null
    return { itens: aplicarFiltros(leitura.presenca.itens, filtros, contexto), totais: filtrarTotais(leitura.totais, filtros, contexto) }
  }, [leitura, contexto, filtros])

  const nomes: Nomes | null = useMemo(
    () =>
      b && {
        eventos: b.eventos,
        locais: b.locais,
        ministerios: b.ministerios,
        unidades: b.estrutura.unidades,
        pessoas: b.pessoas,
        funcoes: b.funcoes,
        tiposEvento: b.tiposEvento,
        tiposEscala: b.tiposEscala,
      },
    [b],
  )

  const de = periodo?.de
  const ate = periodo?.ate
  const relatorio: BaseRelatorio | null = useMemo(
    () =>
      filtrados && nomes && leitura && de && ate && fuso
        ? { fuso, regras: leitura.presenca.regras, agora: leitura.agora, periodo: { de, ate }, itens: filtrados.itens, totais: filtrados.totais, nomes }
        : null,
    [filtrados, nomes, leitura, de, ate, fuso],
  )

  const soComTotais = filtrados && fuso ? mesesSoComTotais(filtrados.itens, filtrados.totais, fuso) : []

  return {
    erroBase: base.erro,
    carregandoBase: !b,
    hoje,
    periodo,
    setPeriodo,
    erroPeriodo,
    filtros,
    setFiltros,
    opcoesFiltro,
    erro,
    carregando: !erroPeriodo && !leitura && !erro,
    relatorio,
    nomes,
    soComTotais,
    semLideranca: ministerioIdsDoLider?.length === 0,
  }
}

export type Analise = ReturnType<typeof usarAnalise>
