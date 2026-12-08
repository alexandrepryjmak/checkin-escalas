import { useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { usarDados } from '../../cliente/dados'
import { usarSessao } from '../../cliente/sessao'
import { partesLocais, somarDias } from '../../shared/escala'
import { hojeNoFuso, limitesDoPeriodo, ROTULO_ENTRADA_PAINEL, ROTULO_SAIDA_PAINEL, validarPeriodo, type PresencaPeriodo } from '../../shared/painel'
import { presencaPorPessoa, situacaoEfetiva } from '../../shared/resumo'
import { mensagemDeErro, usarCarga } from '../config/usarCarga'
import { baixar, montarXlsx, nomeDoArquivo, type LinhaDetalhe } from './exportarRelatorio'
import { rotuloHora } from './formato'

/** Quantas linhas do detalhe a tela mostra por vez; a exportação leva todas. */
const LINHAS_POR_VEZ = 200
const DIAS_PADRAO = 30

export function Relatorio() {
  const { vinculoAtivo } = usarSessao()
  const perfil = vinculoAtivo?.perfil
  if (!vinculoAtivo || (perfil !== 'admin' && perfil !== 'lider' && perfil !== 'consulta')) return <Navigate to="/" replace />
  return <TelaRelatorio key={vinculoAtivo.id} igrejaId={vinculoAtivo.igrejaId} ministerioIdsDoLider={perfil === 'lider' ? vinculoAtivo.ministeriosLiderados : null} />
}

const dataBr = (iso: string) => iso.split('-').reverse().join('/')

function TelaRelatorio({ igrejaId, ministerioIdsDoLider }: { igrejaId: string; ministerioIdsDoLider: string[] | null }) {
  const dados = usarDados()
  const base = usarCarga(async () => {
    const [fuso, eventos, locais, ministerios, pessoas] = await Promise.all([
      dados.lerFuso(igrejaId),
      dados.listarEventos(igrejaId),
      dados.listarLocais(igrejaId),
      dados.listarMinisterios(igrejaId),
      dados.listarPessoas(igrejaId),
    ])
    return { fuso, eventos, locais, ministerios, pessoas }
  }, `relatorio:${igrejaId}`)
  const fuso = base.dados?.fuso ?? null

  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [ministerioId, setMinisterioId] = useState('')
  const [vinculoId, setVinculoId] = useState('')
  const [presenca, setPresenca] = useState<PresencaPeriodo | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [mostrar, setMostrar] = useState(LINHAS_POR_VEZ)
  const [exportando, setExportando] = useState(false)

  // o período padrão são os últimos 30 dias, no fuso da igreja
  const hoje = fuso ? hojeNoFuso(fuso) : null
  const deVale = de !== '' ? de : hoje ? somarDias(hoje, -DIAS_PADRAO) : ''
  const ateVale = ate !== '' ? ate : (hoje ?? '')
  const erroPeriodo = fuso ? validarPeriodo(deVale, ateVale) : null

  useEffect(() => {
    setPresenca(null)
    if (!fuso || validarPeriodo(deVale, ateVale)) return
    let cancelado = false
    const { de: inicio, ate: fim } = limitesDoPeriodo(deVale, ateVale, fuso)
    dados
      // a participação só precisa das situações: sem registros, nenhuma distância chega aqui
      .listarPresenca(igrejaId, inicio, fim, { registros: false, ...(ministerioIdsDoLider ? { ministerioIds: ministerioIdsDoLider } : {}) })
      .then((r) => {
        if (cancelado) return
        setPresenca(r)
        setErro(null)
      })
      .catch((e: unknown) => !cancelado && setErro(mensagemDeErro(e)))
    return () => {
      cancelado = true
    }
  }, [dados, igrejaId, fuso, deVale, ateVale, ministerioIdsDoLider])

  const b = base.dados
  const agora = new Date()
  const regras = presenca?.regras

  const ministeriosDaTela = useMemo(
    () => (b ? b.ministerios.filter((m) => !ministerioIdsDoLider || ministerioIdsDoLider.includes(m.id)) : []),
    [b, ministerioIdsDoLider],
  )
  const doPeriodo = useMemo(() => presenca?.itens.filter((i) => ministerioId === '' || i.ministerioId === ministerioId) ?? [], [presenca, ministerioId])
  const pessoasDoPeriodo = useMemo(() => {
    if (!b) return []
    const ids = [...new Set(doPeriodo.map((i) => i.vinculoId))]
    return ids.map((id) => ({ id, nome: b.pessoas.find((p) => p.id === id)?.nome ?? 'Pessoa' })).sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'))
  }, [b, doPeriodo])

  if (base.erro) return <p role="alert" className="erro">{base.erro}</p>
  if (!b || !fuso) return <p>Carregando.</p>

  const nomeEvento = (id: string) => b.eventos.find((e) => e.id === id)?.nome ?? 'Evento'
  const nomeLocal = (id: string) => b.locais.find((l) => l.id === id)?.nome ?? 'Local'
  const nomeMinisterio = (id: string) => b.ministerios.find((m) => m.id === id)?.nome ?? 'Ministério'
  const nomePessoa = (id: string) => b.pessoas.find((p) => p.id === id)?.nome ?? 'Pessoa'

  const filtrados = doPeriodo.filter((i) => vinculoId === '' || i.vinculoId === vinculoId)
  const resumo =
    regras && !erroPeriodo
      ? presencaPorPessoa(
          filtrados.map((i) => ({ ...i, nome: nomePessoa(i.vinculoId) })),
          limitesDoPeriodo(deVale, ateVale, fuso).de,
          new Date(limitesDoPeriodo(deVale, ateVale, fuso).ate.getTime() - 1),
          { regras, agora },
        )
      : []

  const detalhe: LinhaDetalhe[] = regras
    ? [...filtrados]
        .sort((x, y) => x.inicio.getTime() - y.inicio.getTime() || nomePessoa(x.vinculoId).localeCompare(nomePessoa(y.vinculoId), 'pt-BR'))
        .map((i) => {
          const sit = situacaoEfetiva(i, regras, agora)
          return {
            data: dataBr(partesLocais(i.inicio, fuso).data),
            inicio: rotuloHora(i.inicio, fuso),
            fim: rotuloHora(i.fim, fuso),
            evento: nomeEvento(i.eventoId),
            local: nomeLocal(i.localId),
            ministerio: nomeMinisterio(i.ministerioId),
            pessoa: nomePessoa(i.vinculoId),
            entrada: capitalizar(ROTULO_ENTRADA_PAINEL[sit]),
            saida: sit === 'presente' || sit === 'atrasado' ? capitalizar(ROTULO_SAIDA_PAINEL[i.saida]) : '',
          }
        })
    : []

  async function exportar() {
    setExportando(true)
    try {
      baixar(await montarXlsx(resumo, detalhe), nomeDoArquivo(deVale, ateVale))
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setExportando(false)
    }
  }

  const semDados = presenca !== null && filtrados.length === 0

  return (
    <>
      <h2>Participação nas escalas</h2>
      <div className="filtros">
        <label className="campo">
          De
          <input type="date" value={deVale} onChange={(e) => setDe(e.target.value)} />
        </label>
        <label className="campo">
          Até
          <input type="date" value={ateVale} onChange={(e) => setAte(e.target.value)} />
        </label>
        <label className="campo">
          Ministério
          <select value={ministerioId} onChange={(e) => { setMinisterioId(e.target.value); setVinculoId(''); setMostrar(LINHAS_POR_VEZ) }}>
            <option value="">Todos os ministérios</option>
            {ministeriosDaTela.map((m) => (
              <option key={m.id} value={m.id}>{m.nome}</option>
            ))}
          </select>
        </label>
        <label className="campo">
          Pessoa
          <select value={vinculoId} onChange={(e) => { setVinculoId(e.target.value); setMostrar(LINHAS_POR_VEZ) }}>
            <option value="">Todas as pessoas</option>
            {pessoasDoPeriodo.map((p) => (
              <option key={p.id} value={p.id}>{p.nome}</option>
            ))}
          </select>
        </label>
      </div>
      {erroPeriodo && <p role="alert" className="erro">{erroPeriodo}</p>}
      {erro && <p role="alert" className="erro">{erro}</p>}
      {!erroPeriodo && !presenca && !erro && <p>Carregando.</p>}
      {ministerioIdsDoLider?.length === 0 && <p className="ajuda">Você ainda não lidera nenhum ministério.</p>}
      {semDados && ministerioIdsDoLider?.length !== 0 && <p className="ajuda">Nenhuma escala neste período.</p>}
      {presenca && !erroPeriodo && !semDados && (
        <>
          <div className="acoes">
            <button type="button" className="botao botao-primario" disabled={exportando} onClick={() => void exportar()}>Exportar em Excel</button>
          </div>
          <div className="tabela-rolagem">
            <table aria-label="Participação por pessoa">
              <thead>
                <tr><th>Pessoa</th><th>Escalas</th><th>Chegadas</th><th>Depois do início</th><th>Sem confirmação</th></tr>
              </thead>
              <tbody>
                {resumo.map((p) => (
                  <tr key={p.vinculoId}>
                    <td>{p.nome}</td>
                    <td>{p.escalas}</td>
                    <td>{p.presentes}</td>
                    <td>{p.atrasados}</td>
                    <td>{p.semConfirmacao}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ajuda">Chegadas conta quem avisou a chegada até o fim da tolerância. Depois do início conta quem chegou depois dela. Escalas que ainda aceitam a confirmação de chegada não entram na conta.</p>
          <h3>Detalhe</h3>
          <div className="tabela-rolagem">
            <table aria-label="Detalhe das escalas">
              <thead>
                <tr><th>Data</th><th>Horário</th><th>Evento</th><th>Local</th><th>Ministério</th><th>Pessoa</th><th>Chegada</th><th>Saída</th></tr>
              </thead>
              <tbody>
                {detalhe.slice(0, mostrar).map((l, k) => (
                  <tr key={k}>
                    <td>{l.data}</td>
                    <td>{l.inicio} às {l.fim}</td>
                    <td>{l.evento}</td>
                    <td>{l.local}</td>
                    <td>{l.ministerio}</td>
                    <td>{l.pessoa}</td>
                    <td>{l.entrada}</td>
                    <td>{l.saida}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {detalhe.length > mostrar && (
            <button type="button" className="botao" onClick={() => setMostrar((m) => m + LINHAS_POR_VEZ)}>
              Mostrar mais ({detalhe.length - mostrar} restantes)
            </button>
          )}
        </>
      )}
    </>
  )
}

function capitalizar(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}
