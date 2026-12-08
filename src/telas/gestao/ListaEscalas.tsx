import { chaveOcorrencia, type Evento, type ItemEscala } from '../../shared/escala'
import type { Local, Ministerio, Pessoa } from '../../shared/gestao'
import type { Funcao } from '../../shared/estrutura'
import { mudaDeDia, rotuloData, rotuloHora } from './formato'
import { partesLocais } from '../../shared/escala'

type Props = {
  itens: ItemEscala[]
  eventos: Evento[]
  locais: Local[]
  ministerios: Ministerio[]
  pessoas: Pessoa[]
  funcoes: Funcao[]
  fuso: string
  /** Pode mexer em itens deste ministério? (administrador: todos; líder: os que lidera) */
  podeGerir: (ministerioId: string) => boolean
  onRemover: (itens: ItemEscala[], descricao: string, alvo: string) => void
  ocupado: boolean
}

type Ocorrencia = { chave: string; inicio: Date; fim: Date; eventoId: string; localId: string; itens: ItemEscala[] }

/** Agrupa por data (no fuso da igreja) e, dentro dela, por ocorrência: evento, local e horário. */
function agrupar(itens: ItemEscala[], fuso: string): { data: string; rotulo: Date; ocorrencias: Ocorrencia[] }[] {
  const porOcorrencia = new Map<string, Ocorrencia>()
  for (const i of itens) {
    const chave = chaveOcorrencia(i)
    const o = porOcorrencia.get(chave) ?? { chave, inicio: i.inicio, fim: i.fim, eventoId: i.eventoId, localId: i.localId, itens: [] }
    o.itens.push(i)
    porOcorrencia.set(chave, o)
  }
  const dias = new Map<string, { data: string; rotulo: Date; ocorrencias: Ocorrencia[] }>()
  for (const o of [...porOcorrencia.values()].sort((a, b) => a.inicio.getTime() - b.inicio.getTime())) {
    const data = partesLocais(o.inicio, fuso).data
    const dia = dias.get(data) ?? { data, rotulo: o.inicio, ocorrencias: [] }
    dia.ocorrencias.push(o)
    dias.set(data, dia)
  }
  return [...dias.values()]
}

export function ListaEscalas({ itens, eventos, locais, ministerios, pessoas, funcoes, fuso, podeGerir, onRemover, ocupado }: Props) {
  const nomeEvento = (id: string) => eventos.find((e) => e.id === id)?.nome ?? 'Evento'
  const nomeLocal = (id: string) => locais.find((l) => l.id === id)?.nome ?? 'Local'
  const nomeMinisterio = (id: string) => ministerios.find((m) => m.id === id)?.nome ?? 'Ministério'
  const nomePessoa = (id: string) => pessoas.find((p) => p.id === id)?.nome ?? 'Pessoa'
  const nomeFuncao = (id: string | null | undefined) => (id ? funcoes.find((f) => f.id === id)?.nome ?? null : null)

  if (itens.length === 0) return <p className="ajuda">Nenhuma escala marcada para os próximos dias.</p>

  return (
    <>
      {agrupar(itens, fuso).map((dia) => (
        <section key={dia.data} aria-label={rotuloData(dia.rotulo, fuso)}>
          <h4>{rotuloData(dia.rotulo, fuso)}</h4>
          <ul className="lista">
            {dia.ocorrencias.map((o) => {
              const ministeriosDaOcorrencia = [...new Set(o.itens.map((i) => i.ministerioId))]
              return (
                <li key={o.chave} className="cartao" data-testid="ocorrencia">
                  <strong>{nomeEvento(o.eventoId)}</strong>
                  <p className="ajuda">
                    {nomeLocal(o.localId)}, das {rotuloHora(o.inicio, fuso)} às {rotuloHora(o.fim, fuso)}
                    {mudaDeDia(o.inicio, o.fim, fuso) ? ' (dia seguinte)' : ''}
                  </p>
                  {ministeriosDaOcorrencia.map((mid) => {
                    const doMinisterio = o.itens.filter((i) => i.ministerioId === mid)
                    const gere = podeGerir(mid)
                    return (
                      <div key={mid} role="group" aria-label={`Ministério ${nomeMinisterio(mid)}`}>
                        <h5>{nomeMinisterio(mid)}</h5>
                        <ul className="lista">
                          {doMinisterio.map((i) => (
                            <li key={i.id} className="item">
                              <span className="item-texto">
                                {nomePessoa(i.vinculoId)}
                                {nomeFuncao(i.funcaoId) && <span className="ajuda">Função: {nomeFuncao(i.funcaoId)}</span>}
                              </span>
                              {gere && (
                                <button
                                  type="button"
                                  className="botao"
                                  disabled={ocupado}
                                  onClick={() => onRemover([i], 'Pessoa removida da escala', `${nomePessoa(i.vinculoId)}, ${nomeEvento(o.eventoId)}`)}
                                >
                                  Remover {nomePessoa(i.vinculoId)}
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                        {gere && (
                          <button
                            type="button"
                            className="botao"
                            disabled={ocupado}
                            onClick={() => onRemover(doMinisterio, 'Escala do ministério excluída', `${nomeMinisterio(mid)}, ${nomeEvento(o.eventoId)}`)}
                          >
                            Excluir escala de {nomeMinisterio(mid)}
                          </button>
                        )}
                      </div>
                    )
                  })}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </>
  )
}
