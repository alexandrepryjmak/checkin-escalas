import { useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { usarDados } from '../../cliente/dados'
import { usarSessao } from '../../cliente/sessao'
import { chaveOcorrencia, type Evento } from '../../shared/escala'
import type { Local, Ministerio, Pessoa } from '../../shared/gestao'
import type { Funcao } from '../../shared/estrutura'
import type { Regras } from '../../shared/regras'
import { hojeNoFuso, limitesDoPeriodo, ROTULO_ENTRADA_PAINEL, ROTULO_SAIDA_PAINEL, rotuloDistancia, type ItemPresenca } from '../../shared/painel'
import { agruparPorMinisterio, resumir, situacaoEfetiva } from '../../shared/resumo'
import type { SituacaoEntrada } from '../../shared/tipos'
import { usarCarga } from '../config/usarCarga'
import { CartaoAvisos } from '../voluntario/Instalar'
import { rotuloHora } from './formato'
import { usarAgora, usarPresencaAoVivo } from './usarPresencaAoVivo'

/** Quem já chegou: admin, líder e consulta. O banco decide o que cada perfil lê; a tela só acompanha. */
export function PainelEvento() {
  const { vinculoAtivo } = usarSessao()
  const perfil = vinculoAtivo?.perfil
  if (!vinculoAtivo || (perfil !== 'admin' && perfil !== 'lider' && perfil !== 'consulta')) return <Navigate to="/" replace />
  // a chave refaz a tela quando muda o vínculo (outro perfil vê outros dados)
  // o cartão de avisos só aparece para quem recebe o resumo do líder (admin e líder); consulta não recebe
  return (
    <TelaPainel
      key={vinculoAtivo.id}
      igrejaId={vinculoAtivo.igrejaId}
      ministerioIdsDoLider={perfil === 'lider' ? vinculoAtivo.ministeriosLiderados : null}
      mostrarAvisos={perfil === 'admin' || perfil === 'lider'}
    />
  )
}

type Base = { fuso: string; eventos: Evento[]; locais: Local[]; ministerios: Ministerio[]; pessoas: Pessoa[]; funcoes: Funcao[] }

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

function TelaPainel({ igrejaId, ministerioIdsDoLider, mostrarAvisos }: { igrejaId: string; ministerioIdsDoLider: string[] | null; mostrarAvisos: boolean }) {
  const dados = usarDados()
  const base = usarCarga<Base>(async () => {
    const [fuso, eventos, locais, ministerios, pessoas, funcoes] = await Promise.all([
      dados.lerFuso(igrejaId),
      dados.listarEventos(igrejaId),
      dados.listarLocais(igrejaId),
      dados.listarMinisterios(igrejaId),
      dados.listarPessoas(igrejaId),
      dados.listarFuncoes(igrejaId),
    ])
    return { fuso, eventos, locais, ministerios, pessoas, funcoes }
  }, `painel:${igrejaId}`)
  const agora = usarAgora()
  const [dataEscolhida, setDataEscolhida] = useState('')
  const [chaveEscolhida, setChaveEscolhida] = useState<string | null>(null)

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
  const nomeFuncao = (id: string | null | undefined) => (id ? b.funcoes.find((f) => f.id === id)?.nome ?? null : null)
  const rotuloOcorrencia = (o: Ocorrencia) => `${nomeEvento(o.eventoId)} · ${rotuloHora(o.inicio, b.fuso)} · ${local(o.localId)?.nome ?? 'Local'}`

  return (
    <>
      <h2>Quem já chegou</h2>
      {mostrarAvisos && <CartaoAvisos />}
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
          nomeFuncao={nomeFuncao}
          fuso={b.fuso}
        />
      )}
      {ao_vivo.atualizadoEm && (
        <p className="ajuda" aria-live="polite">Atualizado às {rotuloHora(ao_vivo.atualizadoEm, b.fuso)}. A tela se atualiza sozinha.</p>
      )}
    </>
  )
}

function Ocorrido({
  ocorrencia, titulo, agora, presenca, nomeMinisterio, nomePessoa, nomeFuncao, fuso,
}: {
  ocorrencia: Ocorrencia
  titulo: string
  agora: Date
  presenca: { regras: Regras }
  nomeMinisterio: (id: string) => string
  nomePessoa: (id: string) => string
  nomeFuncao: (id: string | null | undefined) => string | null
  fuso: string
}) {
  // quem segue aguardando depois que a janela fechou já está sem confirmação (a rotina do banco pode demorar)
  const itens = ocorrencia.itens.map((i) => ({ item: i, situacao: situacaoEfetiva(i, presenca.regras, agora) }))
  const c = resumir(itens.map((x) => ({ entrada: x.situacao })))
  const grupos = agruparPorMinisterio(itens.map((x) => ({ ...x, ministerioId: x.item.ministerioId })), nomeMinisterio)

  return (
    <>
      <p className="cabecalho-ocorrencia" data-testid="cabecalho-ocorrencia">{titulo}</p>
      <p className="contadores" data-testid="contadores">
        <span>Chegaram <strong>{c.presentes}</strong></span>{' '}
        <span>Chegaram depois do início <strong>{c.atrasados}</strong></span>{' '}
        <span>A caminho <strong>{c.foraDoLocal}</strong></span>{' '}
        <span>Sem confirmação <strong>{c.semResposta}</strong></span>{' '}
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
                  funcao={nomeFuncao(item.funcaoId)}
                  fuso={fuso}
                />
              ))}
          </ul>
        </section>
      ))}
    </>
  )
}

/**
 * Uma pessoa: a situação sempre em palavras. Quem chegou (no horário ou depois) leva o marcador verde; os demais,
 * o cinza. Sem vermelho e sem mapa: de quem ainda não chegou aparece só a distância aproximada, para quem pode ver.
 */
function LinhaPessoa({ item, situacao, nome, funcao, fuso }: { item: ItemPresenca; situacao: SituacaoEntrada; nome: string; funcao: string | null; fuso: string }) {
  const entrou = situacao === 'presente' || situacao === 'atrasado'
  const distancia = situacao === 'fora_do_local' && item.distanciaM !== null ? rotuloDistancia(item.distanciaM) : null
  return (
    <li className={`item linha-presenca ${entrou ? 'marcador-chegou' : 'marcador-neutro'}`} data-testid="pessoa-linha" data-situacao={situacao}>
      <span className="item-texto">
        <strong>{nome}</strong>
        {funcao && <span className="estado-saida">Função: {funcao}</span>}
      </span>
      <span className="estado">
        {ROTULO_ENTRADA_PAINEL[situacao]}
        {entrou && item.entradaEm ? ` ${rotuloHora(item.entradaEm, fuso)}` : ''}
      </span>
      {distancia && <span className="estado estado-saida">{distancia}</span>}
      {entrou && (
        <span className="estado estado-saida">
          {ROTULO_SAIDA_PAINEL[item.saida]}
          {item.saida !== 'aguardando' && item.saidaEm ? ` ${rotuloHora(item.saidaEm, fuso)}` : ''}
        </span>
      )}
    </li>
  )
}
