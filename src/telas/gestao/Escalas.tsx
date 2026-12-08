import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { usarDados } from '../../cliente/dados'
import { definirContextoLog, registrarAcaoSemFalhar } from '../../cliente/log'
import { usarSessao } from '../../cliente/sessao'
import { MSG_ESCALA_COMECOU, podeAlterarItem, type Evento, type ItemEscala } from '../../shared/escala'
import { mensagemDeErro, usarCarga } from '../config/usarCarga'
import { FormEscala } from './FormEscala'
import { ListaEscalas } from './ListaEscalas'

/** Tela de escalas do administrador e do líder. A guarda aqui é da tela; o banco barra de verdade. */
export function Escalas() {
  const dados = usarDados()
  const { vinculoAtivo } = usarSessao()
  const perfil = vinculoAtivo?.perfil
  const igrejaId = perfil === 'admin' || perfil === 'lider' ? vinculoAtivo!.igrejaId : null

  useEffect(() => {
    definirContextoLog(dados, igrejaId)
    return () => definirContextoLog(dados, null)
  }, [dados, igrejaId])

  if (!igrejaId || !vinculoAtivo) return <Navigate to="/" replace />
  return <TelaEscalas igrejaId={igrejaId} admin={perfil === 'admin'} ministerioIdsDoLider={vinculoAtivo.ministeriosLiderados} />
}

function TelaEscalas({ igrejaId, admin, ministerioIdsDoLider }: { igrejaId: string; admin: boolean; ministerioIdsDoLider: string[] }) {
  const dados = usarDados()
  const carga = usarCarga(async () => {
    const agora = new Date()
    const [fuso, eventos, locais, ministerios, pessoas, regras, itens, funcoes, tiposEvento, tiposEscala] = await Promise.all([
      dados.lerFuso(igrejaId),
      dados.listarEventos(igrejaId),
      dados.listarLocais(igrejaId),
      dados.listarMinisterios(igrejaId),
      dados.listarPessoas(igrejaId),
      dados.lerRegras(igrejaId),
      dados.listarItensEscala(igrejaId, agora),
      dados.listarFuncoes(igrejaId),
      dados.listarTipos(igrejaId, 'evento'),
      dados.listarTipos(igrejaId, 'escala'),
    ])
    return { fuso, eventos, locais, ministerios, pessoas, regras, itens, funcoes, tiposEvento, tiposEscala }
  }, `escalas:${igrejaId}`)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [editandoEvento, setEditandoEvento] = useState<{ id: string; nome: string } | null>(null)
  const [excluindoEvento, setExcluindoEvento] = useState<string | null>(null)

  const c = carga.dados
  if (carga.erro) return <p role="alert" className="erro">{carga.erro}</p>
  if (!c) return <p>Carregando.</p>

  const podeGerir = (ministerioId: string) => admin || ministerioIdsDoLider.includes(ministerioId)
  const ministeriosGeridos = c.ministerios.filter((m) => podeGerir(m.id)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  /** `acao` grava e devolve a descrição do registro; a lista recarrega sempre, mesmo se o registro de ações falhar. */
  async function executar(acao: () => Promise<[string, string]>, depois?: () => void) {
    setOcupado(true)
    setErro(null)
    try {
      const [descricao, alvo] = await acao()
      depois?.()
      const aviso = await registrarAcaoSemFalhar(descricao, alvo)
      if (aviso) setErro(aviso)
    } catch (x) {
      setErro(mensagemDeErro(x))
    } finally {
      carga.recarregar()
      setOcupado(false)
    }
  }

  function remover(itens: ItemEscala[], descricao: string, alvo: string) {
    if (!itens.every((i) => podeAlterarItem(i, c!.regras, new Date()))) return setErro(MSG_ESCALA_COMECOU)
    void executar(async () => {
      await dados.removerItensEscala(itens.map((i) => i.id))
      return [descricao, alvo]
    })
  }

  function renomear(ev: Evento) {
    const nome = (editandoEvento?.nome ?? '').trim()
    if (nome === '') return setErro('Informe o nome do evento.')
    void executar(async () => {
      await dados.renomearEvento(ev.id, nome)
      return ['Evento renomeado', `${ev.nome} para ${nome}`]
    }, () => setEditandoEvento(null))
  }

  function definirTipo(ev: Evento, tipoEventoId: string) {
    const tipo = c!.tiposEvento.find((t) => t.id === tipoEventoId)
    void executar(async () => {
      await dados.definirTipoDoEvento(ev.id, tipo ? tipo.id : null)
      return ['Tipo do evento alterado', `${ev.nome}, ${tipo ? tipo.nome : 'sem tipo'}`]
    })
  }

  function excluir(ev: Evento) {
    // quem decide é o banco: ele olha também os itens passados que esta tela nunca carregou
    setExcluindoEvento(null)
    void executar(async () => {
      await dados.excluirEvento(ev.id)
      return ['Evento excluído', ev.nome]
    })
  }

  return (
    <>
      <h2>Escalas</h2>
      {erro && <p role="alert" className="erro">{erro}</p>}
      <FormEscala
        igrejaId={igrejaId}
        fuso={c.fuso}
        eventos={c.eventos}
        locais={c.locais}
        ministerios={ministeriosGeridos}
        pessoas={c.pessoas}
        funcoes={c.funcoes}
        tiposEvento={c.tiposEvento}
        tiposEscala={c.tiposEscala}
        onSalvo={carga.recarregar}
      />
      <h3>Próximas escalas</h3>
      <ListaEscalas
        itens={c.itens}
        eventos={c.eventos}
        locais={c.locais}
        ministerios={c.ministerios}
        pessoas={c.pessoas}
        funcoes={c.funcoes}
        fuso={c.fuso}
        podeGerir={podeGerir}
        onRemover={remover}
        ocupado={ocupado}
      />
      {admin && c.eventos.length > 0 && (
        <>
          <h3>Eventos</h3>
          <ul className="lista">
            {c.eventos.map((ev) => (
              <li key={ev.id} className="item">
                {editandoEvento?.id === ev.id ? (
                  <>
                    <label className="campo item-texto">
                      Novo nome do evento
                      <input value={editandoEvento.nome} onChange={(e) => setEditandoEvento({ id: ev.id, nome: e.target.value })} />
                    </label>
                    <div className="item-acoes">
                      <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => renomear(ev)}>Salvar nome do evento</button>
                      <button type="button" className="botao" onClick={() => setEditandoEvento(null)}>Cancelar</button>
                    </div>
                  </>
                ) : (
                  <>
                    <strong className="item-texto">{ev.nome}</strong>
                    {c.tiposEvento.length > 0 && (
                      <label className="campo">
                        Tipo de {ev.nome}
                        <select value={ev.tipoEventoId ?? ''} disabled={ocupado} onChange={(e) => definirTipo(ev, e.target.value)}>
                          <option value="">Sem tipo</option>
                          {c.tiposEvento.map((t) => (
                            <option key={t.id} value={t.id}>{t.nome}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    <div className="item-acoes">
                      <button type="button" className="botao" onClick={() => { setErro(null); setEditandoEvento({ id: ev.id, nome: ev.nome }) }}>Renomear evento {ev.nome}</button>
                      {excluindoEvento === ev.id ? (
                        <>
                          <span className="ajuda">Apaga também todas as escalas deste evento.</span>
                          <button type="button" className="botao botao-perigo" disabled={ocupado} onClick={() => excluir(ev)}>Confirmar exclusão</button>
                          <button type="button" className="botao" onClick={() => setExcluindoEvento(null)}>Cancelar</button>
                        </>
                      ) : (
                        <button type="button" className="botao" onClick={() => { setErro(null); setExcluindoEvento(ev.id) }}>Excluir evento {ev.nome}</button>
                      )}
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
