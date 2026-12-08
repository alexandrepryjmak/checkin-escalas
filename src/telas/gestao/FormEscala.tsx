import { useState, type FormEvent } from 'react'
import { usarDados } from '../../cliente/dados'
import { registrarAcaoSemFalhar } from '../../cliente/log'
import { gerarRepeticoes, MAX_SEMANAS, montarPeriodo, validarEscala, type Evento, type NovoItemEscala } from '../../shared/escala'
import type { Local, Ministerio, Pessoa } from '../../shared/gestao'
import type { Classificacao, Funcao } from '../../shared/estrutura'
import { mensagemDeErro } from '../config/usarCarga'

const NOVO = '__novo__'

type Props = {
  igrejaId: string
  fuso: string
  eventos: Evento[]
  locais: Local[]
  /** Só os ministérios que a pessoa pode gerenciar. */
  ministerios: Ministerio[]
  pessoas: Pessoa[]
  /** Funções de todos os ministérios; o formulário mostra as do ministério escolhido. */
  funcoes: Funcao[]
  tiposEvento: Classificacao[]
  tiposEscala: Classificacao[]
  onSalvo: () => void
}

export function FormEscala({ igrejaId, fuso, eventos, locais, ministerios, pessoas, funcoes, tiposEvento, tiposEscala, onSalvo }: Props) {
  const dados = usarDados()
  const [eventoId, setEventoId] = useState<string>(eventos[0]?.id ?? NOVO)
  const [novoNome, setNovoNome] = useState('')
  const [localId, setLocalId] = useState(locais[0]?.id ?? '')
  const [data, setData] = useState('')
  const [inicio, setInicio] = useState('')
  const [fim, setFim] = useState('')
  const [diaSeguinte, setDiaSeguinte] = useState(false)
  const [ministerioId, setMinisterioId] = useState(ministerios[0]?.id ?? '')
  const [escolhidas, setEscolhidas] = useState<string[]>([])
  /** Função de cada pessoa escolhida (id da pessoa para id da função); sem entrada, sem função. */
  const [funcaoDe, setFuncaoDe] = useState<Record<string, string>>({})
  const [tipoEventoId, setTipoEventoId] = useState('')
  const [tipoEscalaId, setTipoEscalaId] = useState('')
  const [semanas, setSemanas] = useState('1')
  const [erros, setErros] = useState<string[]>([])
  const [resultado, setResultado] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const eventoSelecionado = eventoId === NOVO || eventos.some((e) => e.id === eventoId) ? eventoId : NOVO
  const doMinisterio = pessoas.filter((p) => p.ativo && p.ministerioIds.includes(ministerioId))
  const funcoesDoMinisterio = funcoes.filter((f) => f.ministerioId === ministerioId).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  function trocarMinisterio(id: string) {
    setMinisterioId(id)
    setEscolhidas([])
    setFuncaoDe({})
  }

  function alternar(id: string) {
    setEscolhidas((atual) => (atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]))
  }

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setResultado(null)
    const faltas: string[] = []
    const nome = novoNome.trim()
    if (eventoSelecionado === NOVO && nome === '') faltas.push('Informe o nome do evento')
    if (localId === '') faltas.push('Escolha o local')
    if (ministerioId === '') faltas.push('Escolha o ministério')
    if (data === '' || inicio === '' || fim === '') faltas.push('Preencha a data, o início e o fim')
    if (faltas.length > 0) return setErros(faltas)

    const base = montarPeriodo(data, inicio, fim, fuso, diaSeguinte)
    const nSemanas = Number(semanas)
    const problemas = validarEscala({ ...base, agora: new Date(), pessoas: escolhidas.length, semanas: nSemanas })
    if (problemas.length > 0) return setErros(problemas)
    setErros([])

    setOcupado(true)
    try {
      // evento novo com nome que já existe reaproveita o existente
      let evento = eventos.find((x) => x.id === eventoSelecionado)
      if (!evento) {
        evento = eventos.find((x) => x.nome.trim().toLowerCase() === nome.toLowerCase())
        if (!evento) {
          evento = await dados.criarEvento(igrejaId, nome, tipoEventoId === '' ? null : tipoEventoId)
          await registrarAcaoSemFalhar('Evento criado', evento.nome)
        }
      }
      const itens: NovoItemEscala[] = gerarRepeticoes(base, fuso, nSemanas).flatMap((p) =>
        escolhidas.map((vinculoId) => ({
          eventoId: evento.id, ministerioId, vinculoId, localId, inicio: p.inicio, fim: p.fim,
          // só função do ministério escolhido (o banco também recusa outra)
          funcaoId: funcoesDoMinisterio.some((f) => f.id === funcaoDe[vinculoId]) ? funcaoDe[vinculoId] : null,
          tipoEscalaId: tipoEscalaId === '' ? null : tipoEscalaId,
        })),
      )
      const r = await dados.criarItensEscala(igrejaId, itens)
      const ministerio = ministerios.find((m) => m.id === ministerioId)?.nome ?? ''
      // a escala já está gravada: mostra o resultado, zera o formulário e recarrega a lista antes do registro de ações
      const texto = r.jaEscalados > 0
        ? `Escala criada com ${r.criados} item(ns). ${r.jaEscalados} já escalado(s), sem repetir.`
        : `Escala criada com ${r.criados} item(ns).`
      setResultado(texto)
      setEscolhidas([])
      setFuncaoDe({})
      setEventoId(evento.id)
      setNovoNome('')
      onSalvo()
      const aviso = await registrarAcaoSemFalhar('Escala criada', `${evento.nome}, ${ministerio}, ${escolhidas.length} pessoa(s), ${nSemanas} semana(s)`)
      if (aviso) setResultado(`${texto} ${aviso}`)
    } catch (x) {
      setErros([mensagemDeErro(x)])
    } finally {
      setOcupado(false)
    }
  }

  if (ministerios.length === 0) return <p className="ajuda">Você não lidera nenhum ministério para escalar.</p>
  if (locais.length === 0) return <p className="ajuda">Peça a um administrador para cadastrar um local em Configurações.</p>

  return (
    <form className="cartao formulario" onSubmit={(e) => void salvar(e)} noValidate aria-label="Nova escala">
      <h3>Nova escala</h3>
      <label className="campo">
        Evento
        <select value={eventoSelecionado} onChange={(e) => setEventoId(e.target.value)}>
          {eventos.map((ev) => (
            <option key={ev.id} value={ev.id}>{ev.nome}</option>
          ))}
          <option value={NOVO}>Novo evento</option>
        </select>
      </label>
      {eventoSelecionado === NOVO && (
        <label className="campo">
          Nome do novo evento
          <input value={novoNome} onChange={(e) => setNovoNome(e.target.value)} />
        </label>
      )}
      {eventoSelecionado === NOVO && tiposEvento.length > 0 && (
        <label className="campo">
          Tipo de evento
          <select value={tipoEventoId} onChange={(e) => setTipoEventoId(e.target.value)}>
            <option value="">Sem tipo</option>
            {tiposEvento.map((t) => (
              <option key={t.id} value={t.id}>{t.nome}</option>
            ))}
          </select>
        </label>
      )}
      <label className="campo">
        Local
        <select value={localId} onChange={(e) => setLocalId(e.target.value)}>
          {locais.map((l) => (
            <option key={l.id} value={l.id}>{l.nome}</option>
          ))}
        </select>
      </label>
      <div className="grade">
        <label className="campo">
          Data
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </label>
        <label className="campo">
          Início
          <input type="time" value={inicio} onChange={(e) => setInicio(e.target.value)} />
        </label>
        <label className="campo">
          Fim
          <input type="time" value={fim} onChange={(e) => setFim(e.target.value)} />
        </label>
      </div>
      <label className="marcar">
        <input type="checkbox" checked={diaSeguinte} onChange={(e) => setDiaSeguinte(e.target.checked)} />
        Termina no dia seguinte
      </label>
      <p className="ajuda">Horários no fuso da igreja ({fuso}).</p>
      <label className="campo">
        Ministério
        <select value={ministerioId} onChange={(e) => trocarMinisterio(e.target.value)}>
          {ministerios.map((m) => (
            <option key={m.id} value={m.id}>{m.nome}</option>
          ))}
        </select>
      </label>
      {tiposEscala.length > 0 && (
        <label className="campo">
          Tipo de escala
          <select value={tipoEscalaId} onChange={(e) => setTipoEscalaId(e.target.value)}>
            <option value="">Sem tipo</option>
            {tiposEscala.map((t) => (
              <option key={t.id} value={t.id}>{t.nome}</option>
            ))}
          </select>
        </label>
      )}
      <fieldset className="grupo">
        <legend>Pessoas</legend>
        {doMinisterio.length === 0 && <p className="ajuda">Este ministério não tem pessoas ativas.</p>}
        {doMinisterio.map((p) => (
          <div key={p.id}>
            <label className="marcar">
              <input type="checkbox" checked={escolhidas.includes(p.id)} onChange={() => alternar(p.id)} />
              {p.nome}
            </label>
            {escolhidas.includes(p.id) && funcoesDoMinisterio.length > 0 && (
              <label className="campo campo-recuado">
                Função de {p.nome}
                <select value={funcaoDe[p.id] ?? ''} onChange={(e) => setFuncaoDe((atual) => ({ ...atual, [p.id]: e.target.value }))}>
                  <option value="">Sem função</option>
                  {funcoesDoMinisterio.map((f) => (
                    <option key={f.id} value={f.id}>{f.nome}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
        ))}
      </fieldset>
      <label className="campo">
        Repetir toda semana por N semanas (1 a {MAX_SEMANAS})
        <input type="number" min={1} max={MAX_SEMANAS} value={semanas} onChange={(e) => setSemanas(e.target.value)} />
      </label>
      <p className="ajuda">1 significa só esta data.</p>
      {erros.length > 0 && (
        <div role="alert" className="erro">
          {erros.map((m) => (
            <p key={m}>{m}</p>
          ))}
        </div>
      )}
      {resultado && <p role="status" className="ok">{resultado}</p>}
      <div className="acoes">
        <button type="submit" className="botao botao-primario" disabled={ocupado}>Criar escala</button>
      </div>
    </form>
  )
}
