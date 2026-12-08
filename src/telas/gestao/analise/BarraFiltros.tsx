import { caminhoDaUnidade } from '../../../shared/estrutura'
import { FILTROS_VAZIOS, periodoDoAtalho, ROTULO_ATALHO, type Atalho, type Filtros } from '../../../shared/indicadores'
import { rotuloPeriodo } from '../../../shared/relatorios'
import type { Analise } from './usarAnalise'

const ATALHOS: Atalho[] = ['mes_atual', 'mes_passado', 'ano_atual', 'ultimos_12_meses']

/** Período (com atalhos) e os filtros comuns a Painel e Relatórios. */
export function BarraFiltros({ analise, children }: { analise: Analise; children?: React.ReactNode }) {
  const { periodo, hoje, opcoesFiltro, filtros, setFiltros, setPeriodo, nomes } = analise
  if (!periodo || !hoje || !opcoesFiltro || !nomes) return null
  const mudar = (campo: keyof Filtros) => (e: React.ChangeEvent<HTMLSelectElement>) => setFiltros({ ...filtros, [campo]: e.target.value })
  const algumFiltro = Object.values(filtros).some((v) => v !== '')
  const atalhoAtivo = ATALHOS.find((a) => {
    const p = periodoDoAtalho(a, hoje)
    return p.de === periodo.de && p.ate === periodo.ate
  })
  return (
    <section className="barra-filtros" aria-label="Filtros">
      <div className="atalhos" role="group" aria-label="Atalhos de período">
        {ATALHOS.map((a) => (
          <button
            key={a}
            type="button"
            className={`botao botao-pequeno${atalhoAtivo === a ? ' ativo' : ''}`}
            aria-pressed={atalhoAtivo === a}
            onClick={() => setPeriodo(periodoDoAtalho(a, hoje))}
          >
            {ROTULO_ATALHO[a]}
          </button>
        ))}
      </div>
      <div className="filtros">
        <label className="campo">
          De
          <input type="date" value={periodo.de} onChange={(e) => setPeriodo({ ...periodo, de: e.target.value })} />
        </label>
        <label className="campo">
          Até
          <input type="date" value={periodo.ate} onChange={(e) => setPeriodo({ ...periodo, ate: e.target.value })} />
        </label>
        {opcoesFiltro.unidades.length > 0 && (
          <label className="campo">
            Unidade
            <select value={filtros.unidadeId} onChange={mudar('unidadeId')}>
              <option value="">Todas as unidades</option>
              {opcoesFiltro.unidades
                .map((u) => ({ id: u.id, nome: caminhoDaUnidade(nomes.unidades, u.id) }))
                .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
                .map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </select>
          </label>
        )}
        <label className="campo">
          Ministério
          <select value={filtros.ministerioId} onChange={mudar('ministerioId')}>
            <option value="">Todos os ministérios</option>
            {[...opcoesFiltro.ministerios].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        </label>
        {opcoesFiltro.tiposEvento.length > 0 && (
          <label className="campo">
            Tipo de evento
            <select value={filtros.tipoEventoId} onChange={mudar('tipoEventoId')}>
              <option value="">Todos os tipos de evento</option>
              {opcoesFiltro.tiposEvento.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
            </select>
          </label>
        )}
        {opcoesFiltro.tiposEscala.length > 0 && (
          <label className="campo">
            Tipo de escala
            <select value={filtros.tipoEscalaId} onChange={mudar('tipoEscalaId')}>
              <option value="">Todos os tipos de escala</option>
              {opcoesFiltro.tiposEscala.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
            </select>
          </label>
        )}
        <label className="campo">
          Local
          <select value={filtros.localId} onChange={mudar('localId')}>
            <option value="">Todos os locais</option>
            {opcoesFiltro.locais.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
          </select>
        </label>
        {opcoesFiltro.funcoes.length > 0 && (
          <label className="campo">
            Função
            <select value={filtros.funcaoId} onChange={mudar('funcaoId')}>
              <option value="">Todas as funções</option>
              {opcoesFiltro.funcoes
                .map((f) => ({ id: f.id, nome: `${f.nome} (${nomes.ministerios.find((m) => m.id === f.ministerioId)?.nome ?? ''})` }))
                .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
                .map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
            </select>
          </label>
        )}
        {children}
        {algumFiltro && (
          <button type="button" className="botao botao-pequeno" onClick={() => setFiltros(FILTROS_VAZIOS)}>
            Limpar filtros
          </button>
        )}
      </div>
      <p className="sobretitulo barra-periodo" aria-live="polite">Período: {rotuloPeriodo(periodo)}</p>
    </section>
  )
}
