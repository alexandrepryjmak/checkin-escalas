import { lazy, Suspense, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { usarDados } from '../../cliente/dados'
import { usarSessao } from '../../cliente/sessao'
import { chaveOcorrencia, type Evento } from '../../shared/escala'
import type { Local, Ministerio, Pessoa } from '../../shared/gestao'
import type { Regras } from '../../shared/regras'
import { hojeNoFuso, limitesDoPeriodo, ROTULO_ENTRADA_PAINEL, ROTULO_SAIDA_PAINEL, type ItemPresenca } from '../../shared/painel'
import { agruparPorMinisterio, resumir, situacaoEfetiva } from '../../shared/resumo'
import type { Ponto, SituacaoEntrada } from '../../shared/tipos'
import { usarCarga } from '../config/usarCarga'
import { rotuloHora } from './formato'
import { usarAgora, usarPresencaAoVivo } from './usarPresencaAoVivo'

const MapaPresenca = lazy(() => import('./MapaPresenca'))

/** Painel de presença: admin, líder e consulta. O banco decide o que cada perfil lê; a tela só acompanha. */
export function PainelEvento() {
  const { vinculoAtivo } = usarSessao()
  const perfil = vinculoAtivo?.perfil
  if (!vinculoAtivo || (perfil !== 'admin' && perfil !== 'lider' && perfil !== 'consulta')) return <Navigate to="/" replace />
  // a chave refaz a tela quando muda o vínculo (outro perfil vê outros dados)
  return <TelaPainel key={vinculoAtivo.id} igrejaId={vinculoAtivo.igrejaId} ministerioIdsDoLider={perfil === 'lider' ? vinculoAtivo.ministerioIds : null} />
}

type Base = { fuso: string; eventos: Evento[]; locais: Local[]; ministerios: Ministerio[]; pessoas: Pessoa[] }

type Ocorrencia = { chave: string; inicio: Date; fim: Date; eventoId: string; localId: string; itens: ItemPresenca[] }

function agruparOcorrencias(itens: ItemPresenca[]): Ocorrencia[] {
  const mapa = new Map<string, Ocorrencia>()
  for (const i of itens) {
    const chave = chaveOcorrencia(i)
    const o = mapa.get(chave) ?? { chave, inicio: i.inicio, fim: i.fim, eventoId: i.eventoId, localId: i.localId, itens: [] }
    o.itens.push(i)
    mapa.set(chave, o)
  }
  return [...mapa.values()].sort((a, b) => a.inicio.getTime() - b.inicio.getTime())
}

type MapaAberto = { nome: string; local: Local; ponto: Ponto; distanciaM: number | null }

function TelaPainel({ igrejaId, ministerioIdsDoLider }: { igrejaId: string; ministerioIdsDoLider: string[] | null }) {
  const dados = usarDados()
  const base = usarCarga<Base>(async () => {
    const [fuso, eventos, locais, ministerios, pessoas] = await Promise.all([
      dados.lerFuso(igrejaId),
      dados.listarEventos(igrejaId),
      dados.listarLocais(igrejaId),
      dados.listarMinisterios(igrejaId),
      dados.listarPessoas(igrejaId),
    ])
    return { fuso, eventos, locais, ministerios, pessoas }
  }, `painel:${igrejaId}`)
  const agora = usarAgora()
  const [dataEscolhida, setDataEscolhida] = useState('')
  const [chaveEscolhida, setChaveEscolhida] = useState<string | null>(null)
  const [mapa, setMapa] = useState<MapaAberto | null>(null)

  const fuso = base.dados?.fuso ?? null
  const dia = dataEscolhida !== '' ? dataEscolhida : fuso ? hojeNoFuso(fuso, agora) : null
  const intervalo = useMemo(() => {
    if (!fuso || !dia) return null
    const { de, ate } = limitesDoPeriodo(dia, dia, fuso)
    return { de, ate }
  }, [fuso, dia])
  const ao_vivo = usarPresencaAoVivo(igrejaId, intervalo, ministerioIdsDoLider)

  if (base.erro) return <p role="alert" className="erro">{base.erro}</p>
  const b = base.dados
  if (!b || !dia) return <p>Carregando.</p>

  const presenca = ao_vivo.presenca
  const ocorrencias = presenca ? agruparOcorrencias(presenca.itens) : []
  const padrao = ocorrencias.find((o) => o.fim.getTime() >= agora.getTime()) ?? ocorrencias[ocorrencias.length - 1]
  const atual = ocorrencias.find((o) => o.chave === chaveEscolhida) ?? padrao

  const nomeEvento = (id: string) => b.eventos.find((e) => e.id === id)?.nome ?? 'Evento'
  const local = (id: string) => b.locais.find((l) => l.id === id)
  const nomeMinisterio = (id: string) => b.ministerios.find((m) => m.id === id)?.nome ?? 'Ministério'
  const nomePessoa = (id: string) => b.pessoas.find((p) => p.id === id)?.nome ?? 'Pessoa'
  const rotuloOcorrencia = (o: Ocorrencia) => `${nomeEvento(o.eventoId)} · ${rotuloHora(o.inicio, b.fuso)} · ${local(o.localId)?.nome ?? 'Local'}`

  return (
    <>
      <h2>Painel</h2>
      <div className="filtros">
        <label className="campo">
          Data
          <input type="date" value={dia} onChange={(e) => setDataEscolhida(e.target.value)} />
        </label>
        {ocorrencias.length > 1 && atual && (
          <label className="campo">
            Ocorrência
            <select value={atual.chave} onChange={(e) => setChaveEscolhida(e.target.value)}>
              {ocorrencias.map((o) => (
                <option key={o.chave} value={o.chave}>{rotuloOcorrencia(o)}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {ao_vivo.erro && <p role="alert" className="erro">{ao_vivo.erro}</p>}
      {!presenca && !ao_vivo.erro && <p>Carregando.</p>}
      {ministerioIdsDoLider?.length === 0 && <p className="ajuda">Você ainda não lidera nenhum ministério.</p>}
      {presenca && !atual && ministerioIdsDoLider?.length !== 0 && <p className="ajuda">Nenhuma escala neste dia.</p>}
      {presenca && atual && (
        <Ocorrido
          ocorrencia={atual}
          titulo={rotuloOcorrencia(atual)}
          agora={agora}
          presenca={presenca}
          nomeMinisterio={nomeMinisterio}
          nomePessoa={nomePessoa}
          localDe={local}
          fuso={b.fuso}
          onMapa={setMapa}
        />
      )}
      {ao_vivo.atualizadoEm && (
        <p className="ajuda" aria-live="polite">Atualizado às {rotuloHora(ao_vivo.atualizadoEm, b.fuso)}. A tela se atualiza sozinha.</p>
      )}
      {mapa && (
        <Suspense fallback={<p>Carregando o mapa.</p>}>
          <MapaPresenca nome={mapa.nome} local={mapa.local} ponto={mapa.ponto} distanciaM={mapa.distanciaM} onFechar={() => setMapa(null)} />
        </Suspense>
      )}
    </>
  )
}

function Ocorrido({
  ocorrencia, titulo, agora, presenca, nomeMinisterio, nomePessoa, localDe, fuso, onMapa,
}: {
  ocorrencia: Ocorrencia
  titulo: string
  agora: Date
  presenca: { regras: Regras }
  nomeMinisterio: (id: string) => string
  nomePessoa: (id: string) => string
  localDe: (id: string) => Local | undefined
  fuso: string
  onMapa: (m: MapaAberto) => void
}) {
  // quem segue aguardando depois que a janela fechou já está sem resposta (a rotina do banco pode demorar)
  const itens = ocorrencia.itens.map((i) => ({ item: i, situacao: situacaoEfetiva(i, presenca.regras, agora) }))
  const c = resumir(itens.map((x) => ({ entrada: x.situacao })))
  const grupos = agruparPorMinisterio(itens.map((x) => ({ ...x, ministerioId: x.item.ministerioId })), nomeMinisterio)

  return (
    <>
      <p className="cabecalho-ocorrencia" data-testid="cabecalho-ocorrencia">{titulo}</p>
      <p className="contadores" data-testid="contadores">
        <span>Presentes <strong>{c.presentes}</strong></span>{' '}
        <span>Atrasados <strong>{c.atrasados}</strong></span>{' '}
        <span>Fora do local <strong>{c.foraDoLocal}</strong></span>{' '}
        <span>Sem resposta <strong>{c.semResposta}</strong></span>{' '}
        <span>Aguardando <strong>{c.aguardando}</strong></span>
      </p>
      {grupos.map((g) => (
        <section key={g.ministerioId} role="group" aria-label={`Ministério ${nomeMinisterio(g.ministerioId)}`}>
          <h3>{nomeMinisterio(g.ministerioId)}</h3>
          <ul className="lista">
            {g.itens
              .sort((a, b) => nomePessoa(a.item.vinculoId).localeCompare(nomePessoa(b.item.vinculoId), 'pt-BR'))
              .map(({ item, situacao }) => (
                <LinhaPessoa
                  key={item.id}
                  item={item}
                  situacao={situacao}
                  nome={nomePessoa(item.vinculoId)}
                  fuso={fuso}
                  local={localDe(item.localId)}
                  onMapa={onMapa}
                />
              ))}
          </ul>
        </section>
      ))}
    </>
  )
}

function LinhaPessoa({
  item, situacao, nome, fuso, local, onMapa,
}: {
  item: ItemPresenca
  situacao: SituacaoEntrada
  nome: string
  fuso: string
  local: Local | undefined
  onMapa: (m: MapaAberto) => void
}) {
  const registrouEntrada = situacao === 'presente' || situacao === 'atrasado' || situacao === 'fora_do_local'
  const entrou = situacao === 'presente' || situacao === 'atrasado'
  const ponto = situacao === 'fora_do_local' ? item.ponto : null
  return (
    <li className={`item linha-presenca estado-${situacao}`} data-testid="pessoa-linha">
      <strong className="item-texto">{nome}</strong>
      <span className="estado">
        {ROTULO_ENTRADA_PAINEL[situacao]}
        {registrouEntrada && item.entradaEm ? ` ${rotuloHora(item.entradaEm, fuso)}` : ''}
      </span>
      {entrou && item.saida === 'aguardando' && <span className="estado estado-saida">saída pendente</span>}
      {entrou && item.saida !== 'aguardando' && (
        <span className="estado estado-saida">
          {ROTULO_SAIDA_PAINEL[item.saida]}
          {item.saidaEm ? ` ${rotuloHora(item.saidaEm, fuso)}` : ''}
        </span>
      )}
      {ponto && local && (
        <button
          type="button"
          className="botao botao-link"
          aria-label={`ver no mapa, ${nome}`}
          onClick={() => onMapa({ nome, local, ponto, distanciaM: item.distanciaM })}
        >
          ver no mapa
        </button>
      )}
    </li>
  )
}
