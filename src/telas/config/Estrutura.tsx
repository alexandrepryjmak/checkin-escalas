import { useState, type CSSProperties, type FormEvent } from 'react'
import { usarDados } from '../../cliente/dados'
import { registrarAcaoSemFalhar } from '../../cliente/log'
import {
  achatarArvore, caminhoDaUnidade, descendentes, montarArvore, validarMovimento, validarNivel,
  type Estrutura as DadosEstrutura, type Nivel, type Unidade,
} from '../../shared/estrutura'
import type { Ministerio, Pessoa } from '../../shared/gestao'
import { mensagemDeErro, usarCarga } from './usarCarga'

type Carga = DadosEstrutura & { ministerios: Ministerio[]; pessoas: Pessoa[] }

/** Recuo por nível na lista de unidades e no organograma (padding-left, ver .recuado em estilo.css). */
const recuado = (profundidade: number) => ({ '--profundidade': profundidade }) as CSSProperties

/**
 * Estrutura ministerial: níveis livres, unidades em árvore, ministérios nas unidades e líderes de unidade.
 * Opcional: igreja sem estrutura continua usando só os ministérios. Só o administrador; o banco também decide.
 */
export function Estrutura({ igrejaId }: { igrejaId: string }) {
  const dados = usarDados()
  const carga = usarCarga<Carga>(async () => {
    const [estrutura, ministerios, pessoas] = await Promise.all([
      dados.listarEstrutura(igrejaId),
      dados.listarMinisterios(igrejaId),
      dados.listarPessoas(igrejaId),
    ])
    return { ...estrutura, ministerios, pessoas }
  }, `estrutura:${igrejaId}`)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  if (carga.erro) return <p role="alert" className="erro">{carga.erro}</p>
  const c = carga.dados
  if (!c) return <p>Carregando.</p>

  /** Grava, registra a ação e recarrega; o erro aparece no topo da seção. Devolve se deu certo. */
  async function executar(acao: () => Promise<[string, string]>): Promise<boolean> {
    setOcupado(true)
    setErro(null)
    try {
      const [descricao, alvo] = await acao()
      // a gravação já deu certo: falha no Registro vira aviso, não erro da ação
      const aviso = await registrarAcaoSemFalhar(descricao, alvo)
      if (aviso) setErro(aviso)
      return true
    } catch (x) {
      setErro(mensagemDeErro(x))
      return false
    } finally {
      carga.recarregar()
      setOcupado(false)
    }
  }

  const comum = { igrejaId, c, ocupado, executar, setErro }
  return (
    <>
      <h3>Estrutura</h3>
      <p className="ajuda">
        Opcional. Monte os níveis (por exemplo Campus, Área e Departamento), as unidades em árvore e ligue cada
        ministério a uma unidade. Quem lidera uma unidade acompanha todos os ministérios abaixo dela.
      </p>
      {erro && <p role="alert" className="erro">{erro}</p>}
      <Organograma c={c} />
      <Niveis {...comum} />
      <Unidades {...comum} />
      <MinisteriosNaEstrutura {...comum} />
    </>
  )
}

type PropsSecao = {
  igrejaId: string
  c: Carga
  ocupado: boolean
  executar: (acao: () => Promise<[string, string]>) => Promise<boolean>
  setErro: (erro: string | null) => void
}

/** Lista recuada: uma linha por unidade, com o nível, os líderes e os ministérios. */
function Organograma({ c }: { c: Carga }) {
  const linhas = achatarArvore(montarArvore(c.unidades))
  const nomeNivel = (id: string) => c.niveis.find((n) => n.id === id)?.nome ?? 'Nível'
  const nomePessoa = (id: string) => c.pessoas.find((p) => p.id === id)?.nome ?? 'Pessoa'
  const semUnidade = c.ministerios.filter((m) => !m.unidadeId || !c.unidades.some((u) => u.id === m.unidadeId))
  return (
    <section aria-label="Organograma">
      <h4>Organograma</h4>
      {linhas.length === 0 && <p className="ajuda">Nenhuma unidade cadastrada.</p>}
      <ul className="organograma">
        {linhas.map(({ unidade, profundidade }) => {
          const lideres = c.liderancas.filter((l) => l.unidadeId === unidade.id).map((l) => nomePessoa(l.vinculoId)).sort((a, b) => a.localeCompare(b, 'pt-BR'))
          const ministerios = c.ministerios.filter((m) => m.unidadeId === unidade.id).map((m) => m.nome).sort((a, b) => a.localeCompare(b, 'pt-BR'))
          return (
            <li
              key={unidade.id}
              className="organograma-linha"
              style={recuado(profundidade)}
              data-testid="organograma-linha"
              data-profundidade={profundidade}
            >
              <span className="sobretitulo">{nomeNivel(unidade.nivelId)}</span>
              <strong>{unidade.nome}</strong>
              <span className="ajuda">{lideres.length > 0 ? `Líderes: ${lideres.join(', ')}` : 'Sem líder'}</span>
              {ministerios.length > 0 && <span className="ajuda">Ministérios: {ministerios.join(', ')}</span>}
            </li>
          )
        })}
      </ul>
      {semUnidade.length > 0 && linhas.length > 0 && (
        <p className="ajuda">Ministérios sem unidade: {semUnidade.map((m) => m.nome).sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', ')}.</p>
      )}
    </section>
  )
}

function Niveis({ igrejaId, c, ocupado, executar, setErro }: PropsSecao) {
  const dados = usarDados()
  const [nome, setNome] = useState('')
  const [ordem, setOrdem] = useState('')
  const [editando, setEditando] = useState<{ id: string; nome: string; ordem: string } | null>(null)
  const [excluindo, setExcluindo] = useState<string | null>(null)

  function adicionar(e: FormEvent) {
    e.preventDefault()
    const novo = { nome: nome.trim(), ordem: ordem.trim() === '' ? NaN : Number(ordem) }
    const erros = validarNivel(c.niveis, null, novo)
    if (erros.length > 0) return setErro(erros[0])
    void executar(async () => {
      await dados.criarNivel(igrejaId, novo)
      setNome('')
      setOrdem('')
      return ['Nível criado', `${novo.nome}, ordem ${novo.ordem}`]
    })
  }

  function salvar(n: Nivel) {
    if (!editando) return
    const novo = { nome: editando.nome.trim(), ordem: editando.ordem.trim() === '' ? NaN : Number(editando.ordem) }
    const erros = validarNivel(c.niveis, n.id, novo)
    if (erros.length > 0) return setErro(erros[0])
    void executar(async () => {
      await dados.atualizarNivel(n.id, novo)
      setEditando(null)
      return ['Nível alterado', `${n.nome} para ${novo.nome}, ordem ${novo.ordem}`]
    })
  }

  return (
    <section aria-label="Níveis">
      <h4>Níveis</h4>
      {c.niveis.length === 0 && <p className="ajuda">Nenhum nível cadastrado. Comece pelo nível mais alto, com ordem 1.</p>}
      <ul className="lista">
        {[...c.niveis].sort((a, b) => a.ordem - b.ordem).map((n) => (
          <li key={n.id} className="item">
            {editando?.id === n.id ? (
              <>
                <label className="campo item-texto">
                  Nome do nível
                  <input value={editando.nome} onChange={(e) => setEditando({ ...editando, nome: e.target.value })} />
                </label>
                <label className="campo">
                  Ordem
                  <input inputMode="numeric" value={editando.ordem} onChange={(e) => setEditando({ ...editando, ordem: e.target.value })} />
                </label>
                <div className="item-acoes">
                  <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => salvar(n)}>Salvar nível</button>
                  <button type="button" className="botao" onClick={() => setEditando(null)}>Cancelar</button>
                </div>
              </>
            ) : (
              <>
                <span className="item-texto">
                  <strong>{n.nome}</strong>
                  <span className="ajuda">Ordem {n.ordem}</span>
                </span>
                <div className="item-acoes">
                  <button type="button" className="botao" onClick={() => { setErro(null); setEditando({ id: n.id, nome: n.nome, ordem: String(n.ordem) }) }}>Editar nível {n.nome}</button>
                  {excluindo === n.id ? (
                    <>
                      <button type="button" className="botao botao-perigo" disabled={ocupado} onClick={() => { setExcluindo(null); void executar(async () => { await dados.excluirNivel(n.id); return ['Nível excluído', n.nome] }) }}>
                        Confirmar exclusão
                      </button>
                      <button type="button" className="botao" onClick={() => setExcluindo(null)}>Cancelar</button>
                    </>
                  ) : (
                    <button type="button" className="botao" onClick={() => { setErro(null); setExcluindo(n.id) }}>Excluir nível {n.nome}</button>
                  )}
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      <form className="cartao formulario" onSubmit={adicionar} noValidate aria-label="Novo nível">
        <div className="grade">
          <label className="campo">
            Nome do novo nível
            <input value={nome} onChange={(e) => setNome(e.target.value)} />
          </label>
          <label className="campo">
            Ordem do novo nível
            <input inputMode="numeric" value={ordem} onChange={(e) => setOrdem(e.target.value)} />
          </label>
        </div>
        <p className="ajuda">A ordem vai de 1 (o nível mais alto) a 99.</p>
        <div className="acoes">
          <button type="submit" className="botao botao-primario" disabled={ocupado}>Adicionar nível</button>
        </div>
      </form>
    </section>
  )
}

/** Unidade na forma em que o formulário edita: unidade acima vazia é raiz. */
type FormUnidade = { nome: string; nivelId: string; paiId: string }

function Unidades({ igrejaId, c, ocupado, executar, setErro }: PropsSecao) {
  const dados = usarDados()
  const primeiroNivel = [...c.niveis].sort((a, b) => a.ordem - b.ordem)[0]?.id ?? ''
  const [nova, setNova] = useState<FormUnidade>({ nome: '', nivelId: '', paiId: '' })
  const [editando, setEditando] = useState<(FormUnidade & { id: string }) | null>(null)
  const [novoLider, setNovoLider] = useState<Record<string, string>>({})
  const [excluindo, setExcluindo] = useState<string | null>(null)

  const linhas = achatarArvore(montarArvore(c.unidades))
  const niveis = [...c.niveis].sort((a, b) => a.ordem - b.ordem)
  const nomeNivel = (id: string) => c.niveis.find((n) => n.id === id)?.nome ?? 'Nível'
  const nomeUnidade = (id: string | null) => c.unidades.find((u) => u.id === id)?.nome ?? ''
  const nomePessoa = (id: string) => c.pessoas.find((p) => p.id === id)?.nome ?? 'Pessoa'
  const podemLiderar = c.pessoas.filter((p) => p.ativo && (p.perfil === 'lider' || p.perfil === 'admin')).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  function validar(id: string | null, f: FormUnidade): string | null {
    if (f.nome.trim() === '') return 'Informe o nome da unidade.'
    if (f.nivelId === '') return 'Escolha o nível da unidade.'
    return validarMovimento(c.unidades, id, f.paiId === '' ? null : f.paiId)
  }

  function adicionar(e: FormEvent) {
    e.preventDefault()
    const f = { ...nova, nivelId: nova.nivelId || primeiroNivel }
    const problema = validar(null, f)
    if (problema) return setErro(problema)
    void executar(async () => {
      await dados.criarUnidade(igrejaId, { nome: f.nome.trim(), nivelId: f.nivelId, paiId: f.paiId === '' ? null : f.paiId })
      setNova({ nome: '', nivelId: f.nivelId, paiId: f.paiId })
      return ['Unidade criada', f.paiId === '' ? f.nome.trim() : `${f.nome.trim()}, abaixo de ${nomeUnidade(f.paiId)}`]
    })
  }

  function salvar(u: Unidade) {
    if (!editando) return
    const problema = validar(u.id, editando)
    if (problema) return setErro(problema)
    void executar(async () => {
      await dados.atualizarUnidade(u.id, { nome: editando.nome.trim(), nivelId: editando.nivelId, paiId: editando.paiId === '' ? null : editando.paiId })
      setEditando(null)
      const onde = editando.paiId === '' ? 'no topo da estrutura' : `abaixo de ${nomeUnidade(editando.paiId)}`
      return ['Unidade alterada', `${editando.nome.trim()}, ${onde}`]
    })
  }

  function adicionarLider(u: Unidade) {
    const vinculoId = novoLider[u.id] ?? ''
    if (vinculoId === '') return setErro('Escolha a pessoa que vai liderar a unidade.')
    void executar(async () => {
      await dados.adicionarLideranca(igrejaId, u.id, vinculoId)
      setNovoLider((atual) => ({ ...atual, [u.id]: '' }))
      return ['Líder de unidade adicionado', `${nomePessoa(vinculoId)}, ${u.nome}`]
    })
  }

  /** Opções de unidade acima: todas, menos a própria e as que estão abaixo dela. */
  const opcoesPai = (id: string | null) => {
    const proibidas = id ? new Set([id, ...descendentes(c.unidades, id)]) : new Set<string>()
    return linhas.filter((l) => !proibidas.has(l.unidade.id))
  }

  if (c.niveis.length === 0) {
    return (
      <section aria-label="Unidades">
        <h4>Unidades</h4>
        <p className="ajuda">Cadastre pelo menos um nível para criar unidades.</p>
      </section>
    )
  }

  return (
    <section aria-label="Unidades">
      <h4>Unidades e líderes</h4>
      {linhas.length === 0 && <p className="ajuda">Nenhuma unidade cadastrada.</p>}
      <ul className="lista">
        {linhas.map(({ unidade: u, profundidade }) => {
          const lideres = c.liderancas.filter((l) => l.unidadeId === u.id)
          const candidatos = podemLiderar.filter((p) => !lideres.some((l) => l.vinculoId === p.id))
          return (
            <li key={u.id} className="item recuado" style={recuado(profundidade)} data-testid="unidade" data-unidade={u.nome} data-profundidade={profundidade}>
              {editando?.id === u.id ? (
                <>
                  <label className="campo item-texto">
                    Nome da unidade
                    <input value={editando.nome} onChange={(e) => setEditando({ ...editando, nome: e.target.value })} />
                  </label>
                  <label className="campo">
                    Nível
                    <select value={editando.nivelId} onChange={(e) => setEditando({ ...editando, nivelId: e.target.value })}>
                      {niveis.map((n) => <option key={n.id} value={n.id}>{n.nome}</option>)}
                    </select>
                  </label>
                  <label className="campo">
                    Unidade acima
                    <select value={editando.paiId} onChange={(e) => setEditando({ ...editando, paiId: e.target.value })}>
                      <option value="">Nenhuma (topo da estrutura)</option>
                      {opcoesPai(u.id).map((l) => <option key={l.unidade.id} value={l.unidade.id}>{caminhoDaUnidade(c.unidades, l.unidade.id)}</option>)}
                    </select>
                  </label>
                  <div className="item-acoes">
                    <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => salvar(u)}>Salvar unidade</button>
                    <button type="button" className="botao" onClick={() => setEditando(null)}>Cancelar</button>
                  </div>
                </>
              ) : (
                <>
                  <span className="item-texto">
                    <strong>{u.nome}</strong>
                    <span className="ajuda">
                      {nomeNivel(u.nivelId)}{u.paiId ? `, abaixo de ${nomeUnidade(u.paiId)}` : ', no topo da estrutura'}
                    </span>
                  </span>
                  <div className="item-acoes">
                    <button type="button" className="botao" onClick={() => { setErro(null); setEditando({ id: u.id, nome: u.nome, nivelId: u.nivelId, paiId: u.paiId ?? '' }) }}>Editar unidade {u.nome}</button>
                    {excluindo === u.id ? (
                      <>
                        <span className="ajuda">Os líderes desta unidade deixam de liderá-la.</span>
                        <button type="button" className="botao botao-perigo" disabled={ocupado} onClick={() => { setExcluindo(null); void executar(async () => { await dados.excluirUnidade(u.id); return ['Unidade excluída', u.nome] }) }}>
                          Confirmar exclusão
                        </button>
                        <button type="button" className="botao" onClick={() => setExcluindo(null)}>Cancelar</button>
                      </>
                    ) : (
                      <button type="button" className="botao" onClick={() => { setErro(null); setExcluindo(u.id) }}>Excluir unidade {u.nome}</button>
                    )}
                  </div>
                </>
              )}
              <div className="item-detalhe">
                <p className="ajuda">{lideres.length === 0 ? 'Sem líder.' : 'Líderes:'}</p>
                {lideres.length > 0 && (
                  <ul className="lista">
                    {lideres.map((l) => (
                      <li key={l.id} className="item">
                        <span className="item-texto">{nomePessoa(l.vinculoId)}</span>
                        <button type="button" className="botao" disabled={ocupado} onClick={() => void executar(async () => { await dados.removerLideranca(l.id); return ['Líder de unidade removido', `${nomePessoa(l.vinculoId)}, ${u.nome}`] })}>
                          Remover {nomePessoa(l.vinculoId)} de {u.nome}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {candidatos.length > 0 && (
                  <div className="acoes">
                    <label className="campo">
                      Novo líder de {u.nome}
                      <select value={novoLider[u.id] ?? ''} onChange={(e) => setNovoLider((atual) => ({ ...atual, [u.id]: e.target.value }))}>
                        <option value="">Escolha uma pessoa</option>
                        {candidatos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                      </select>
                    </label>
                    <button type="button" className="botao" disabled={ocupado} onClick={() => adicionarLider(u)}>Adicionar líder a {u.nome}</button>
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <p className="ajuda">Só pessoas ativas com perfil líder ou administrador podem liderar uma unidade.</p>
      <form className="cartao formulario" onSubmit={adicionar} noValidate aria-label="Nova unidade">
        <label className="campo">
          Nome da nova unidade
          <input value={nova.nome} onChange={(e) => setNova({ ...nova, nome: e.target.value })} />
        </label>
        <div className="grade">
          <label className="campo">
            Nível da nova unidade
            <select value={nova.nivelId || primeiroNivel} onChange={(e) => setNova({ ...nova, nivelId: e.target.value })}>
              {niveis.map((n) => <option key={n.id} value={n.id}>{n.nome}</option>)}
            </select>
          </label>
          <label className="campo">
            Unidade acima da nova
            <select value={nova.paiId} onChange={(e) => setNova({ ...nova, paiId: e.target.value })}>
              <option value="">Nenhuma (topo da estrutura)</option>
              {opcoesPai(null).map((l) => <option key={l.unidade.id} value={l.unidade.id}>{caminhoDaUnidade(c.unidades, l.unidade.id)}</option>)}
            </select>
          </label>
        </div>
        <div className="acoes">
          <button type="submit" className="botao botao-primario" disabled={ocupado}>Adicionar unidade</button>
        </div>
      </form>
    </section>
  )
}

function MinisteriosNaEstrutura({ c, ocupado, executar }: PropsSecao) {
  const dados = usarDados()
  const linhas = achatarArvore(montarArvore(c.unidades))
  if (c.unidades.length === 0 || c.ministerios.length === 0) return null

  function ligar(m: Ministerio, unidadeId: string) {
    const destino = unidadeId === '' ? null : unidadeId
    const nome = c.unidades.find((u) => u.id === destino)?.nome ?? ''
    void executar(async () => {
      await dados.definirUnidadeDoMinisterio(m.id, destino)
      return destino ? ['Ministério ligado à unidade', `${m.nome}, ${nome}`] : ['Ministério desligado da unidade', m.nome]
    })
  }

  return (
    <section aria-label="Ministérios na estrutura">
      <h4>Ministérios na estrutura</h4>
      <p className="ajuda">O ministério continua sendo onde as pessoas são escaladas. A unidade diz onde ele fica na estrutura.</p>
      <ul className="lista">
        {[...c.ministerios].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((m) => (
          <li key={m.id} className="item">
            <label className="campo item-texto">
              Unidade de {m.nome}
              <select value={m.unidadeId ?? ''} disabled={ocupado} onChange={(e) => ligar(m, e.target.value)}>
                <option value="">Sem unidade</option>
                {linhas.map((l) => <option key={l.unidade.id} value={l.unidade.id}>{caminhoDaUnidade(c.unidades, l.unidade.id)}</option>)}
              </select>
            </label>
          </li>
        ))}
      </ul>
    </section>
  )
}
