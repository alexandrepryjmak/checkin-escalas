// Histórico inventado da demonstração, para o painel e os relatórios terem o que mostrar: cultos de domingo e
// de quarta, ensaios mensais e uma conferência, nos últimos meses até ontem, mais os totais mensais (sem nomes)
// de dois meses mais antigos, como se a limpeza já os tivesse guardado. Nada de hoje em diante: "Quem já chegou"
// e as escalas futuras seguem vazias até alguém criar uma escala. Sempre igual para a mesma data de hoje.
import type { Evento } from '../shared/escala'
import type { Pessoa } from '../shared/gestao'
import { instanteNoFuso, partesLocais, somarDias } from '../shared/escala'
import type { TotalMensal } from '../shared/indicadores'
import type { SituacaoEntrada, SituacaoSaida } from '../shared/tipos'

const FUSO = 'America/Sao_Paulo'
const LOUVOR = 'ministerio-louvor'
const RECEPCAO = 'ministerio-recepcao'
const MIDIA = 'ministerio-midia'

type ItemHistorico = {
  id: string; eventoId: string; ministerioId: string; vinculoId: string; localId: string; inicio: Date; fim: Date
  entrada: SituacaoEntrada; saida: SituacaoSaida; funcaoId: string | null; tipoEscalaId: string | null
}
type RegistroHistorico = { itemId: string; tipo: 'entrada' | 'saida'; situacao: string; em: Date; distanciaM: number | null }

export type Historico = { pessoas: Pessoa[]; eventos: Evento[]; itens: ItemHistorico[]; registros: RegistroHistorico[]; totais: TotalMensal[] }

/** Voluntários só do histórico (ninguém dos perfis de demonstração, para não mexer no Histórico de quem testa). */
const VOLUNTARIOS: { id: string; nome: string; email: string; ministerio: string }[] = [
  { id: 'hist-helena', nome: 'Helena Araújo', email: 'helena.araujo@exemplo.com', ministerio: LOUVOR },
  { id: 'hist-iris', nome: 'Íris Gonçalves', email: 'iris.goncalves@exemplo.com', ministerio: LOUVOR },
  { id: 'hist-joao', nome: 'João Pereira', email: 'joao.pereira@exemplo.com', ministerio: LOUVOR },
  { id: 'hist-lucia', nome: 'Lúcia Ferraz', email: 'lucia.ferraz@exemplo.com', ministerio: LOUVOR },
  { id: 'hist-marcio', nome: 'Márcio Tavares', email: 'marcio.tavares@exemplo.com', ministerio: RECEPCAO },
  { id: 'hist-natalia', nome: 'Natália Brandão', email: 'natalia.brandao@exemplo.com', ministerio: RECEPCAO },
  { id: 'hist-otavio', nome: 'Otávio Sá', email: 'otavio.sa@exemplo.com', ministerio: RECEPCAO },
  { id: 'hist-paula', nome: 'Paula Côrtes', email: 'paula.cortes@exemplo.com', ministerio: MIDIA },
  { id: 'hist-rai', nome: 'Raí Müller', email: 'rai.muller@exemplo.com', ministerio: MIDIA },
]
const doMinisterio = (m: string) => VOLUNTARIOS.filter((v) => v.ministerio === m).map((v) => v.id)

const EVENTOS: Evento[] = [
  { id: 'hist-evento-manha', nome: 'Culto da manhã', repeteSemanal: true, tipoEventoId: 'tipo-evento-domingo' },
  { id: 'hist-evento-quarta', nome: 'Culto de quarta, 19h30', repeteSemanal: true, tipoEventoId: 'tipo-evento-quarta' },
  { id: 'hist-evento-ensaio', nome: 'Ensaio geral', repeteSemanal: false, tipoEventoId: null },
  { id: 'hist-evento-conferencia', nome: 'Conferência de jovens', repeteSemanal: false, tipoEventoId: 'tipo-evento-especial' },
]

/** Gerador pseudoaleatório fixo (mulberry32): o mesmo histórico a cada carga. */
function sorteador(semente: number): () => number {
  let a = semente >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const diaDaSemana = (data: string) => {
  const [a, m, d] = data.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay()
}

function mesesAntes(primeiroDoMes: string, n: number): string {
  const [a, m] = primeiroDoMes.split('-').map(Number)
  const total = a * 12 + (m - 1) - n
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-01`
}

/** Meses de dados vivos (o atual e os anteriores) e meses mais antigos só com totais. */
export const MESES_VIVOS = 10
export const MESES_SO_TOTAIS = 2

export function gerarHistoricoDemo(agora: Date): Historico {
  const hoje = partesLocais(agora, FUSO).data
  const mesAtual = `${hoje.slice(0, 7)}-01`
  const primeiroDia = mesesAntes(mesAtual, MESES_VIVOS - 1)
  const sortear = sorteador(20261207)
  const itens: ItemHistorico[] = []
  const registros: RegistroHistorico[] = []
  let n = 0

  function escalar(data: string, evento: string, local: string, hIni: string, hFim: string, ministerio: string, pessoas: string[], funcoes: (string | null)[], tipoEscala: string | null, mesIndice: number) {
    const inicio = instanteNoFuso(data, hIni, FUSO)
    const fim = instanteNoFuso(data, hFim, FUSO)
    pessoas.forEach((vinculoId, k) => {
      const id = `hist-item-${++n}`
      // a pontualidade melhora devagar ao longo dos meses; a Recepção chega mais cedo
      const melhora = mesIndice * 0.012 + (ministerio === RECEPCAO ? 0.06 : 0)
      const r = sortear()
      let entrada: SituacaoEntrada
      if (r < 0.64 + melhora) entrada = 'presente'
      else if (r < 0.78 + melhora * 0.5) entrada = 'atrasado'
      else if (r < 0.84 + melhora * 0.5) entrada = 'fora_do_local'
      else entrada = 'sem_resposta'
      const chegou = entrada === 'presente' || entrada === 'atrasado'
      const saida: SituacaoSaida = chegou ? (sortear() < 0.82 ? 'confirmada' : 'nao_confirmada') : 'aguardando'
      itens.push({ id, eventoId: evento, ministerioId: ministerio, vinculoId, localId: local, inicio, fim, entrada, saida, funcaoId: funcoes[k] ?? null, tipoEscalaId: tipoEscala })
      if (entrada === 'presente') registros.push({ itemId: id, tipo: 'entrada', situacao: 'presente', em: new Date(inicio.getTime() - (5 + Math.floor(sortear() * 25)) * 60_000), distanciaM: null })
      if (entrada === 'atrasado') registros.push({ itemId: id, tipo: 'entrada', situacao: 'atrasado', em: new Date(inicio.getTime() + (16 + Math.floor(sortear() * 30)) * 60_000), distanciaM: null })
      if (entrada === 'fora_do_local') registros.push({ itemId: id, tipo: 'entrada', situacao: 'fora_do_local', em: new Date(inicio.getTime() - 10 * 60_000), distanciaM: (3 + Math.floor(sortear() * 25)) * 100 })
      if (saida === 'confirmada') registros.push({ itemId: id, tipo: 'saida', situacao: 'confirmada', em: fim, distanciaM: null })
    })
  }

  const rodizio = (lista: string[], quantos: number, semana: number) => Array.from({ length: quantos }, (_, k) => lista[(semana + k) % lista.length])
  let semana = 0
  for (let data = primeiroDia; data < hoje; data = somarDias(data, 1)) {
    const mesIndice = (Number(data.slice(0, 4)) * 12 + Number(data.slice(5, 7))) - (Number(primeiroDia.slice(0, 4)) * 12 + Number(primeiroDia.slice(5, 7)))
    const dow = diaDaSemana(data)
    if (dow === 0) {
      semana++
      escalar(data, 'hist-evento-manha', 'local-templo', '09:00', '11:00', LOUVOR, rodizio(doMinisterio(LOUVOR), 3, semana), ['funcao-vocal', 'funcao-guitarra', 'funcao-teclado'], 'tipo-escala-regular', mesIndice)
      escalar(data, 'hist-evento-manha', 'local-templo', '09:00', '11:00', RECEPCAO, rodizio(doMinisterio(RECEPCAO), 2, semana), ['funcao-porta', 'funcao-acolhida'], 'tipo-escala-regular', mesIndice)
      escalar(data, 'hist-evento-manha', 'local-templo', '09:00', '11:00', MIDIA, rodizio(doMinisterio(MIDIA), 2, semana), ['funcao-projecao', 'funcao-som'], 'tipo-escala-regular', mesIndice)
    } else if (dow === 3) {
      escalar(data, 'hist-evento-quarta', 'local-templo', '19:30', '21:30', LOUVOR, rodizio(doMinisterio(LOUVOR), 2, semana + 1), ['funcao-vocal', 'funcao-teclado'], 'tipo-escala-regular', mesIndice)
      escalar(data, 'hist-evento-quarta', 'local-templo', '19:30', '21:30', MIDIA, rodizio(doMinisterio(MIDIA), 1, semana), ['funcao-transmissao'], null, mesIndice)
    } else if (dow === 6 && Number(data.slice(8)) <= 7) {
      escalar(data, 'hist-evento-ensaio', 'local-ensaio', '15:00', '17:00', LOUVOR, doMinisterio(LOUVOR), ['funcao-vocal', 'funcao-guitarra', 'funcao-teclado', 'funcao-bateria'], 'tipo-escala-ensaio', mesIndice)
    }
    // conferência no dia 20 do terceiro e do sétimo mês, com reforço na recepção
    if ((mesIndice === 2 || mesIndice === 6) && data.slice(8) === '20') {
      escalar(data, 'hist-evento-conferencia', 'local-templo', '19:00', '22:00', RECEPCAO, doMinisterio(RECEPCAO), ['funcao-porta', 'funcao-acolhida', 'funcao-acolhida'], 'tipo-escala-reforco', mesIndice)
      escalar(data, 'hist-evento-conferencia', 'local-templo', '19:00', '22:00', MIDIA, doMinisterio(MIDIA), ['funcao-som', 'funcao-transmissao'], 'tipo-escala-reforco', mesIndice)
    }
  }

  // dois meses mais antigos, já limpos: só os totais, sem nomes de pessoas
  const totais: TotalMensal[] = []
  for (let k = MESES_VIVOS + MESES_SO_TOTAIS - 1; k >= MESES_VIVOS; k--) {
    const mes = mesesAntes(mesAtual, k)
    const linha = (ministerioId: string, ministerioNome: string, tipoEventoNome: string | null, funcaoNome: string | null, escalados: number, noHorario: number, depois: number, longe: number): TotalMensal => ({
      mes, ministerioId, ministerioNome, tipoEventoNome, tipoEscalaNome: 'Regular', localNome: 'Templo principal', funcaoNome,
      escalados, noHorario, depoisDoInicio: depois, foraDoLocal: longe, semConfirmacao: escalados - noHorario - depois - longe,
    })
    totais.push(
      linha(LOUVOR, 'Louvor', 'Culto de domingo', 'Vocal', 13, 7, 3, 1),
      linha(LOUVOR, 'Louvor', 'Culto de domingo', 'Guitarra', 4, 2, 1, 0),
      linha(LOUVOR, 'Louvor', 'Culto de quarta', 'Teclado', 8, 5, 1, 1),
      linha(RECEPCAO, 'Recepção', 'Culto de domingo', 'Porta principal', 9, 6, 2, 0),
      linha(MIDIA, 'Mídia', 'Culto de domingo', 'Som', 8, 4, 2, 1),
    )
  }

  const pessoas: Pessoa[] = VOLUNTARIOS.map((v) => ({ id: v.id, nome: v.nome, email: v.email, perfil: 'voluntario', ativo: true, ministerioIds: [v.ministerio] }))
  return { pessoas, eventos: EVENTOS.map((e) => ({ ...e })), itens, registros, totais }
}

/** Histórico do estado inicial: só no modo demonstração. No app real, o módulo da demonstração é carregado junto
 * (a porta de dados escolhe em tempo de execução), mas não gasta tempo gerando cerca de 450 itens à toa. */
export function historicoInicial(modoDemo: boolean, agora: Date): Historico {
  return modoDemo ? gerarHistoricoDemo(agora) : { pessoas: [], eventos: [], itens: [], registros: [], totais: [] }
}
