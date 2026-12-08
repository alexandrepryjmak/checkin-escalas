import { createContext, createElement, useContext, type ReactNode } from 'react'
import type { EntradaLog, Local, Ministerio, NovaPessoa, NovoLocal, Pessoa, ResultadoImportacao } from '../shared/gestao'
import type { Evento, ItemEscala, NovoItemEscala, ResultadoCriacao } from '../shared/escala'
import type { Regras } from '../shared/regras'
import type { RespostaEntrada, RespostaSaida } from '../shared/checkinApi'
import type { MinhaEscala, MinhasEscalas } from '../shared/minhasEscalas'
import type { OpcoesPresenca, PresencaPeriodo } from '../shared/painel'
import type { Leitura } from './localizacao'
import type { IgrejaPlataforma, NovaIgreja, NumerosIgreja } from '../shared/plataforma'
import type { Vinculo } from '../shared/tipos'
import type { OpcoesTotais, TotalMensal } from '../shared/indicadores'
import type { Classificacao, Estrutura, Funcao, Lideranca, Nivel, NovaUnidade, NovoNivel, TipoClassificacao, Unidade } from '../shared/estrutura'
import { MODO_DEMO } from './demo'
import { dadosDemo } from './dadosDemo'
import { dadosSupabase } from './dadosSupabase'

export type DadosSessao = { vinculos: Vinculo[]; dono: boolean }

/**
 * Porta de dados do app. As telas só conhecem esta interface:
 * dadosSupabase é a real, dadosDemo guarda tudo em memória.
 */
export interface Dados {
  /** Vínculos da sessão (já ligados pelo e-mail) e se a pessoa é dona da plataforma. */
  carregarSessao(): Promise<DadosSessao>
  /** Há aceite da versão atual do termo, não revogado, nesta igreja? */
  termoAceito(igrejaId: string): Promise<boolean>
  aceitarTermo(igrejaId: string): Promise<void>
  revogarTermo(igrejaId: string): Promise<void>
  /** O aceite vigente (versão atual, não revogado) e quando foi feito; nulo se não houver. */
  lerAceiteTermo(igrejaId: string): Promise<{ versao: string; aceitoEm: Date } | null>

  // ---- Check-in da própria pessoa (qualquer perfil pode ser escalado) ----
  /** Meus itens que terminam em `desde` ou depois, do mais cedo ao mais tarde, com fuso e regras da igreja. */
  listarMinhasEscalas(igrejaId: string, vinculoId: string, desde: Date): Promise<MinhasEscalas>
  /** Meus itens que terminaram antes de `ate`, do mais recente ao mais antigo. Sem coordenadas. */
  listarMeuHistorico(igrejaId: string, vinculoId: string, ate: Date): Promise<{ fuso: string; itens: MinhaEscala[] }>
  /** Cheguei: só o servidor grava. A leitura vai à função, que calcula a distância e a descarta. Falha com ErroCheckin. */
  fazerCheckin(itemId: string, leitura: Leitura): Promise<RespostaEntrada>
  /** Estou saindo: não usa localização. Falha com ErroCheckin. */
  fazerCheckout(itemId: string): Promise<RespostaSaida>

  // ---- Avisos no celular (Web Push) ----
  /** Grava o aparelho no nome de quem está logado; se outra pessoa o tinha, ele passa para esta. */
  salvarInscricaoPush(endpoint: string, chaves: { p256dh: string; auth: string }): Promise<void>
  /** Remove só o aparelho da própria pessoa. */
  removerInscricaoPush(endpoint: string): Promise<void>
  /** Manda um aviso de teste aos aparelhos de quem está logado; devolve quantos receberam. */
  enviarAvisoTeste(): Promise<number>

  // ---- Configurações da igreja (só o administrador; o banco também recusa os demais) ----
  listarLocais(igrejaId: string): Promise<Local[]>
  criarLocal(igrejaId: string, local: NovoLocal): Promise<Local>
  atualizarLocal(id: string, local: NovoLocal): Promise<void>
  /** Falha com mensagem clara se o local já está em alguma escala. */
  excluirLocal(id: string): Promise<void>

  listarMinisterios(igrejaId: string): Promise<Ministerio[]>
  /** Lança MinisterioJaExiste quando o nome já existe na igreja. */
  criarMinisterio(igrejaId: string, nome: string): Promise<Ministerio>
  renomearMinisterio(id: string, nome: string): Promise<void>
  /** Liga o ministério a uma unidade da estrutura, ou desliga (nulo). Só o administrador. */
  definirUnidadeDoMinisterio(ministerioId: string, unidadeId: string | null): Promise<void>

  // ---- Estrutura ministerial (leitura: admin, líder, consulta; escrita: só o administrador) ----
  listarEstrutura(igrejaId: string): Promise<Estrutura>
  /** Nome e ordem únicos na igreja: falha com mensagem clara. */
  criarNivel(igrejaId: string, nivel: NovoNivel): Promise<Nivel>
  atualizarNivel(id: string, nivel: NovoNivel): Promise<void>
  /** Recusado quando o nível tem unidades. */
  excluirNivel(id: string): Promise<void>
  /** Recusa ciclo e unidade acima de outra igreja, com mensagem clara. */
  criarUnidade(igrejaId: string, unidade: NovaUnidade): Promise<Unidade>
  atualizarUnidade(id: string, unidade: NovaUnidade): Promise<void>
  /** Recusado quando há unidades ou ministérios abaixo; as lideranças da unidade saem junto. */
  excluirUnidade(id: string): Promise<void>
  /** Só vínculo ativo com perfil líder ou administrador. */
  adicionarLideranca(igrejaId: string, unidadeId: string, vinculoId: string): Promise<Lideranca>
  removerLideranca(id: string): Promise<void>

  // ---- Funções (por ministério: admin e líder do ministério) e tipos (só admin) ----
  listarFuncoes(igrejaId: string): Promise<Funcao[]>
  criarFuncao(igrejaId: string, ministerioId: string, nome: string): Promise<Funcao>
  renomearFuncao(id: string, nome: string): Promise<void>
  /** Recusado quando a função já está em escalas. */
  excluirFuncao(id: string): Promise<void>
  /** Tipos de evento ou de escala da igreja, pelo nome. */
  listarTipos(igrejaId: string, tipo: TipoClassificacao): Promise<Classificacao[]>
  criarTipo(igrejaId: string, tipo: TipoClassificacao, nome: string): Promise<Classificacao>
  renomearTipo(tipo: TipoClassificacao, id: string, nome: string): Promise<void>
  /** Recusado quando o tipo já está em uso. */
  excluirTipo(tipo: TipoClassificacao, id: string): Promise<void>

  listarPessoas(igrejaId: string): Promise<Pessoa[]>
  /** Lança EmailJaCadastrado quando o e-mail já existe na igreja. */
  criarPessoa(igrejaId: string, pessoa: NovaPessoa): Promise<Pessoa>
  /** Lança EmailJaCadastrado quando o novo e-mail é de outra pessoa da igreja. */
  atualizarPessoa(igrejaId: string, id: string, pessoa: NovaPessoa): Promise<void>
  /** Desativar mantém o histórico: só marca ativo = false, nunca apaga. */
  desativarPessoa(id: string): Promise<void>
  /**
   * Importação, tudo ou nada: cria os ministérios que faltam (nome sem diferenciar caixa e espaços) e as
   * pessoas como voluntário, pula e-mails já cadastrados e devolve as contagens.
   */
  importarPessoas(igrejaId: string, linhas: { nome: string; email: string; ministerio: string }[]): Promise<ResultadoImportacao>

  lerRegras(igrejaId: string): Promise<Regras>
  salvarRegras(igrejaId: string, regras: Regras): Promise<void>

  // ---- Escalas (admin: todos os ministérios; líder: só os que lidera; o banco também decide) ----
  /** Fuso horário da igreja (nome IANA). */
  lerFuso(igrejaId: string): Promise<string>
  listarEventos(igrejaId: string): Promise<Evento[]>
  /** Administrador e líder criam; o tipo de evento é opcional. */
  criarEvento(igrejaId: string, nome: string, tipoEventoId?: string | null): Promise<Evento>
  /** Só o administrador. */
  renomearEvento(id: string, nome: string): Promise<void>
  /** Só o administrador: põe, troca ou tira (nulo) o tipo de um evento que já existe. */
  definirTipoDoEvento(id: string, tipoEventoId: string | null): Promise<void>
  /** Só o administrador; apaga também as escalas do evento. */
  excluirEvento(id: string): Promise<void>
  /** Itens que ainda não terminaram em `desde` (fim >= desde), do mais cedo ao mais tarde. */
  listarItensEscala(igrejaId: string, desde: Date): Promise<ItemEscala[]>
  /** Cria os itens numa transação só; quem já está escalado (mesmo evento, local e início) é pulado e contado. Nunca grava entrada nem saída. */
  criarItensEscala(igrejaId: string, itens: NovoItemEscala[]): Promise<ResultadoCriacao>
  removerItensEscala(ids: string[]): Promise<void>

  // ---- Painel de presença e relatório (admin: toda a igreja; líder: só os ministérios que lidera; consulta: toda a igreja, só leitura) ----
  /**
   * Itens com início em [de, ate), do mais cedo ao mais tarde, com fuso e regras da igreja. Com `registros`
   * (o padrão), traz horários e distância, lidos só pela visão registros_visiveis: a distância de quem ainda
   * não chegou vem nula quando o banco não deixa o perfil ver. Nunca há coordenadas. Com `ministerioIds`, a consulta já pede só esses ministérios. Pagina em vez de cortar.
   */
  listarPresenca(igrejaId: string, de: Date, ate: Date, opcoes?: OpcoesPresenca): Promise<PresencaPeriodo>
  /**
   * Totais mensais que a limpeza guardou (0016), sem nomes de pessoas, com mês ('YYYY-MM-01') entre `deMes` e
   * `ateMes`, inclusive. Admin e consulta: a igreja toda; líder: os ministérios do escopo (o banco filtra).
   * Com `ministerioIds`, só esses (lista vazia: nada). Pagina em vez de cortar.
   */
  listarTotaisMensais(igrejaId: string, deMes: string, ateMes: string, opcoes?: OpcoesTotais): Promise<TotalMensal[]>
  /** Avisa quando algum item de escala da igreja muda (tempo real). Devolve a função que cancela a assinatura. */
  assinarItens(igrejaId: string, aoMudar: () => void): () => void

  // ---- Dono da plataforma (só ele; o banco também recusa os demais). Só contagens: nada de pessoas nem escalas ----
  /** Igrejas da plataforma, ativas e inativas, pelo nome. Não traz administrador nem pessoa. */
  listarIgrejas(): Promise<IgrejaPlataforma[]>
  /** Cria a igreja com as regras padrão e o administrador (ele entra ao usar este e-mail). Devolve o id. Mensagem clara para nome, fuso ou e-mail inválidos. */
  criarIgreja(nova: NovaIgreja): Promise<string>
  /** Acrescenta outro administrador. A resposta é a mesma para qualquer e-mail: nunca revela se ele existe em outra igreja. */
  convidarAdmin(igrejaId: string, email: string): Promise<void>
  /** Desativar corta o acesso de todas as pessoas da igreja até a reativação. */
  definirIgrejaAtiva(igrejaId: string, ativa: boolean): Promise<void>
  /** Uma linha por igreja: pessoas ativas, escalas e chegadas dos últimos 30 dias. */
  lerNumerosGerais(): Promise<NumerosIgreja[]>

  listarLog(igrejaId: string): Promise<EntradaLog[]>
  /** Acrescenta uma linha ao registro de ações. Nunca recebe localização nem e-mail de terceiros. */
  registrarAcao(igrejaId: string, acao: string, alvo: string): Promise<void>
}

const ContextoDados = createContext<Dados | null>(null)

export function ProvedorDados({ dados, children }: { dados?: Dados; children: ReactNode }) {
  const valor = dados ?? (MODO_DEMO ? dadosDemo : dadosSupabase)
  return createElement(ContextoDados.Provider, { value: valor }, children)
}

export function usarDados(): Dados {
  const dados = useContext(ContextoDados)
  if (!dados) throw new Error('usarDados fora do ProvedorDados')
  return dados
}
