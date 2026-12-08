import { useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { usarSessao } from '../../cliente/sessao'
import {
  avisoSoTotais, descreverFiltros, montarRelatorio, PESSOA_FORA, RELATORIOS, textoCelula, type BaseRelatorio, type IdRelatorio, type Tabela,
} from '../../shared/relatorios'
import { BarraFiltros } from './analise/BarraFiltros'
import { Exportacao } from './analise/Exportacao'
import { usarAnalise } from './analise/usarAnalise'
import { montarPacote } from './exportar/pacote'

/** Quantas linhas a tela mostra por vez; a exportação leva todas. */
const LINHAS_POR_VEZ = 200

/** Relatórios: os oito, cada um com tabela na tela e exportação. Substitui a antiga Participação. */
export function Relatorios() {
  const { vinculoAtivo } = usarSessao()
  const perfil = vinculoAtivo?.perfil
  if (!vinculoAtivo || (perfil !== 'admin' && perfil !== 'lider' && perfil !== 'consulta')) return <Navigate to="/" replace />
  return (
    <TelaRelatorios
      key={vinculoAtivo.id}
      igrejaId={vinculoAtivo.igrejaId}
      igrejaNome={vinculoAtivo.igrejaNome}
      ministerioIdsDoLider={perfil === 'lider' ? vinculoAtivo.ministeriosLiderados : null}
    />
  )
}

function TelaRelatorios({ igrejaId, igrejaNome, ministerioIdsDoLider }: { igrejaId: string; igrejaNome: string; ministerioIdsDoLider: string[] | null }) {
  // o relatório de chegada mostra a hora e, quando a regra deixa, a distância aproximada: lê os registros (registros_visiveis)
  const analise = usarAnalise(igrejaId, ministerioIdsDoLider, { registros: true })
  const [escolhido, setEscolhido] = useState<IdRelatorio>('chegada')
  const [vinculoId, setVinculoId] = useState('')
  const [noArquivo, setNoArquivo] = useState<Set<IdRelatorio>>(() => new Set(RELATORIOS.map((r) => r.id)))
  const [mostrar, setMostrar] = useState(LINHAS_POR_VEZ)
  const { relatorio, nomes } = analise

  const pessoasDoPeriodo = useMemo(() => {
    if (!relatorio) return []
    const ids = [...new Set(relatorio.itens.map((i) => i.vinculoId))]
    return ids
      .map((id) => ({ id, nome: relatorio.nomes.pessoas.find((p) => p.id === id)?.nome ?? PESSOA_FORA }))
      .sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'))
  }, [relatorio])

  // a pessoa escolhida filtra os itens; os totais guardados não têm pessoa e saem da conta
  const base: BaseRelatorio | null = useMemo(
    () => (relatorio && vinculoId ? { ...relatorio, itens: relatorio.itens.filter((i) => i.vinculoId === vinculoId), totais: [] } : relatorio),
    [relatorio, vinculoId],
  )
  const tabela = useMemo(() => (base ? montarRelatorio(escolhido, base) : null), [base, escolhido])
  const aviso = vinculoId ? undefined : avisoSoTotais(analise.soComTotais)

  if (analise.erroBase) return <p role="alert" className="erro">{analise.erroBase}</p>
  if (analise.carregandoBase) return <p>Carregando.</p>

  const nomePessoa = pessoasDoPeriodo.find((p) => p.id === vinculoId)?.nome
  const textoFiltros = () => {
    const f = nomes ? descreverFiltros(analise.filtros, nomes) : 'Sem filtros'
    return nomePessoa ? (f === 'Sem filtros' ? `Pessoa: ${nomePessoa}` : `${f}, Pessoa: ${nomePessoa}`) : f
  }

  return (
    <>
      <h2>Relatórios</h2>
      <BarraFiltros analise={analise}>
        <label className="campo">
          Pessoa
          <select value={vinculoId} onChange={(e) => { setVinculoId(e.target.value); setMostrar(LINHAS_POR_VEZ) }}>
            <option value="">Todas as pessoas</option>
            {pessoasDoPeriodo.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </label>
      </BarraFiltros>
      {analise.erroPeriodo && <p role="alert" className="erro">{analise.erroPeriodo}</p>}
      {analise.erro && <p role="alert" className="erro">{analise.erro}</p>}
      {analise.carregando && <p>Carregando.</p>}
      {analise.semLideranca && <p className="ajuda">Você ainda não lidera nenhum ministério.</p>}
      {base && tabela && (
        <>
          {aviso && <p className="aviso-totais">{aviso}</p>}
          <div className="escolha-relatorio" role="group" aria-label="Relatório">
            {RELATORIOS.map((r) => (
              <button
                key={r.id}
                type="button"
                className={`botao botao-pequeno${escolhido === r.id ? ' ativo' : ''}`}
                aria-pressed={escolhido === r.id}
                onClick={() => { setEscolhido(r.id); setMostrar(LINHAS_POR_VEZ) }}
              >
                {r.titulo}
              </button>
            ))}
          </div>
          <h3>{tabela.titulo}</h3>
          <TabelaRelatorio tabela={tabela} limite={mostrar} />
          {tabela.linhas.length > mostrar && (
            <button type="button" className="botao" onClick={() => setMostrar((m) => m + LINHAS_POR_VEZ)}>
              Mostrar mais ({tabela.linhas.length - mostrar} restantes)
            </button>
          )}
          {tabela.nota && <p className="ajuda">{tabela.nota}</p>}
          <p className="ajuda">Os percentuais são sobre os escalados (escalas que já começaram). Longe do local conta quem tocou em Cheguei antes de chegar e não confirmou depois.</p>

          <fieldset className="grupo">
            <legend>Relatórios nos arquivos</legend>
            <div className="grade">
              {RELATORIOS.map((r) => (
                <label key={r.id} className="marcar">
                  <input
                    type="checkbox"
                    checked={noArquivo.has(r.id)}
                    onChange={(e) => {
                      const novo = new Set(noArquivo)
                      if (e.target.checked) novo.add(r.id)
                      else novo.delete(r.id)
                      setNoArquivo(novo)
                    }}
                  />
                  {r.titulo}
                </label>
              ))}
            </div>
          </fieldset>
          <Exportacao
            desabilitado={noArquivo.size === 0}
            pacote={() =>
              montarPacote({
                igreja: igrejaNome,
                titulo: 'Relatórios',
                base,
                filtros: textoFiltros(),
                relatorios: RELATORIOS.map((r) => r.id).filter((id) => noArquivo.has(id)),
                aviso,
              })
            }
          />
        </>
      )}
    </>
  )
}

function TabelaRelatorio({ tabela, limite }: { tabela: Tabela; limite: number }) {
  if (tabela.linhas.length === 0) return <p className="ajuda">Nenhuma escala neste período.</p>
  return (
    <div className="tabela-rolagem">
      <table aria-label={tabela.titulo}>
        <thead>
          <tr>{tabela.colunas.map((c) => <th key={c} scope="col">{c}</th>)}</tr>
        </thead>
        <tbody>
          {tabela.linhas.slice(0, limite).map((l, k) => (
            <tr key={k}>{l.map((c, j) => <td key={j}>{textoCelula(c)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
