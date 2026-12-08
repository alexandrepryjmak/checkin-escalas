import { useMemo } from 'react'
import { Navigate } from 'react-router-dom'
import { usarSessao } from '../../cliente/sessao'
import { rotuloPercentual } from '../../shared/indicadores'
import { avisoSoTotais, cartoesIndicadores, descreverFiltros, graficosDoPainel, indicadoresDoPeriodo, type IdRelatorio } from '../../shared/relatorios'
import { BarraFiltros } from './analise/BarraFiltros'
import { Exportacao } from './analise/Exportacao'
import { usarAnalise } from './analise/usarAnalise'
import { montarPacote } from './exportar/pacote'
import { Grafico } from './graficos/Grafico'

/** Tabelas que o arquivo do painel leva, além dos cartões e dos gráficos. */
const TABELAS_DO_PAINEL: IdRelatorio[] = ['volume', 'ministerio', 'tipo_evento', 'tipo_escala', 'funcao', 'local']

/** Painel: indicadores e gráficos do período. Admin e consulta: a igreja toda; líder: o que lidera. */
export function PainelIndicadores() {
  const { vinculoAtivo } = usarSessao()
  const perfil = vinculoAtivo?.perfil
  if (!vinculoAtivo || (perfil !== 'admin' && perfil !== 'lider' && perfil !== 'consulta')) return <Navigate to="/" replace />
  return (
    <TelaPainel
      key={vinculoAtivo.id}
      igrejaId={vinculoAtivo.igrejaId}
      igrejaNome={vinculoAtivo.igrejaNome}
      ministerioIdsDoLider={perfil === 'lider' ? vinculoAtivo.ministeriosLiderados : null}
    />
  )
}

function TelaPainel({ igrejaId, igrejaNome, ministerioIdsDoLider }: { igrejaId: string; igrejaNome: string; ministerioIdsDoLider: string[] | null }) {
  const analise = usarAnalise(igrejaId, ministerioIdsDoLider, { registros: false })
  const { relatorio, nomes } = analise
  const indicadores = useMemo(() => (relatorio ? indicadoresDoPeriodo(relatorio) : null), [relatorio])
  const graficos = useMemo(() => (relatorio ? graficosDoPainel(relatorio) : []), [relatorio])
  const aviso = avisoSoTotais(analise.soComTotais)

  if (analise.erroBase) return <p role="alert" className="erro">{analise.erroBase}</p>
  if (analise.carregandoBase) return <p>Carregando.</p>

  return (
    <>
      <h2>Painel</h2>
      <BarraFiltros analise={analise} />
      {analise.erroPeriodo && <p role="alert" className="erro">{analise.erroPeriodo}</p>}
      {analise.erro && <p role="alert" className="erro">{analise.erro}</p>}
      {analise.carregando && <p>Carregando.</p>}
      {analise.semLideranca && <p className="ajuda">Você ainda não lidera nenhum ministério.</p>}
      {relatorio && indicadores && (
        <>
          {aviso && <p className="aviso-totais">{aviso}</p>}
          {indicadores.escalados === 0 && indicadores.aAcontecer === 0 && <p className="ajuda">Nenhuma escala neste período.</p>}
          <ul className="indicadores" aria-label="Indicadores" data-testid="indicadores">
            {cartoesIndicadores(indicadores).map((c) => (
              <li key={c.rotulo} className="indicador">
                <span className="indicador-rotulo">{c.rotulo}</span>
                <span className="indicador-valor">{c.valor}</span>
                {c.percentual !== undefined && <span className="indicador-pct">{rotuloPercentual(c.percentual)}</span>}
              </li>
            ))}
          </ul>
          <p className="ajuda">
            Escalados são as escalas do período que já começaram, somadas aos totais guardados dos meses que passaram do prazo de guarda. Os percentuais são sobre os escalados. Longe do local conta quem tocou em Cheguei antes de chegar e não confirmou depois.
          </p>
          <Exportacao
            pacote={() =>
              nomes &&
              montarPacote({
                igreja: igrejaNome,
                titulo: 'Painel',
                base: relatorio,
                filtros: descreverFiltros(analise.filtros, nomes),
                relatorios: TABELAS_DO_PAINEL,
                aviso,
              })
            }
          />
          <div className="graficos">
            {graficos.map((g) => <Grafico key={g.id} grafico={g} />)}
          </div>
        </>
      )}
    </>
  )
}
