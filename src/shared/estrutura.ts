// Estrutura ministerial da igreja: níveis livres (Campus, Área, Departamento...), unidades em árvore,
// ministérios pendurados nas unidades e líderes de unidade. Funções puras: a regra que vale é a do banco
// (0015_estrutura.sql), estas espelham a regra para a tela e para a demonstração.

/** Nível da estrutura, por exemplo "Campus" (ordem 1) ou "Departamento" (ordem 3). */
export type Nivel = { id: string; nome: string; ordem: number }
export type NovoNivel = Omit<Nivel, 'id'>

/** Uma unidade da árvore. Sem pai, é raiz. */
export type Unidade = { id: string; nivelId: string; paiId: string | null; nome: string }
export type NovaUnidade = Omit<Unidade, 'id'>

/** Pessoa (vínculo com perfil líder ou administrador) que lidera a unidade e tudo o que está abaixo dela. */
export type Lideranca = { id: string; unidadeId: string; vinculoId: string }

export type Estrutura = { niveis: Nivel[]; unidades: Unidade[]; liderancas: Lideranca[] }

/** Função de uma pessoa na escala, própria de um ministério (Vocal, Guitarra, Porta principal...). */
export type Funcao = { id: string; ministerioId: string; nome: string }

/** Classificações livres: tipo de evento (Culto de domingo...) e tipo de escala (Regular, Reforço...). */
export type TipoClassificacao = 'evento' | 'escala'
export type Classificacao = { id: string; nome: string }

export const MSG_CICLO = 'Uma unidade não pode ficar abaixo dela mesma nem de uma unidade que está abaixo dela.'
export const MSG_PAI_INEXISTENTE = 'A unidade acima não existe nesta igreja.'
export const MSG_UNIDADE_OCUPADA = 'Esta unidade tem unidades ou ministérios abaixo dela. Mova ou desligue antes de excluir.'
export const MSG_NIVEL_EM_USO = 'Este nível tem unidades. Mude o nível delas antes de excluir.'
export const MSG_LIDER_PERFIL = 'Só pessoas ativas com perfil líder ou administrador podem liderar uma unidade.'
export const MSG_FUNCAO_EM_USO = 'Esta função já está em escalas e não pode ser excluída.'
export const MSG_TIPO_EM_USO = 'Este tipo já está em uso e não pode ser excluído.'
export const MSG_NOME_REPETIDO = 'Já existe um item com este nome.'

/** Comparação de nomes igual aos índices únicos do banco: minúsculas, sem espaços nas pontas. */
export const chaveNome = (nome: string) => nome.trim().toLowerCase()

export type NoArvore = { unidade: Unidade; filhos: NoArvore[] }

const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR')

/**
 * Árvore das unidades, raízes e filhos em ordem alfabética. Unidade cujo pai não está na lista vira raiz.
 * Se os dados vierem com ciclo (o banco recusa, mas a tela não confia), cada unidade aparece uma vez só.
 */
export function montarArvore(unidades: Unidade[]): NoArvore[] {
  const ids = new Set(unidades.map((x) => x.id))
  const filhosDe = new Map<string | null, Unidade[]>()
  for (const x of unidades) {
    const pai = x.paiId !== null && ids.has(x.paiId) ? x.paiId : null
    filhosDe.set(pai, [...(filhosDe.get(pai) ?? []), x])
  }
  const vistos = new Set<string>()
  const montar = (pai: string | null): NoArvore[] =>
    (filhosDe.get(pai) ?? [])
      .filter((x) => !vistos.has(x.id))
      .sort(porNome)
      .map((x) => {
        vistos.add(x.id)
        return { unidade: x, filhos: montar(x.id) }
      })
  const arvore = montar(null)
  // o que sobrou só pode estar num ciclo sem raiz: entra como raiz, uma vez
  for (const x of [...unidades].sort(porNome)) {
    if (!vistos.has(x.id)) {
      vistos.add(x.id)
      arvore.push({ unidade: x, filhos: montar(x.id) })
    }
  }
  return arvore
}

/** Uma linha por unidade, na ordem da árvore, com a profundidade (0 na raiz) para a lista recuada. */
export function achatarArvore(arvore: NoArvore[], profundidade = 0): { unidade: Unidade; profundidade: number }[] {
  return arvore.flatMap((n) => [{ unidade: n.unidade, profundidade }, ...achatarArvore(n.filhos, profundidade + 1)])
}

/** Ids de todas as unidades abaixo de `id` (sem ela). Termina mesmo com ciclo nos dados. */
export function descendentes(unidades: Unidade[], id: string): Set<string> {
  const saida = new Set<string>()
  const fila = [id]
  while (fila.length > 0) {
    const atual = fila.shift()!
    for (const x of unidades) {
      if (x.paiId === atual && x.id !== id && !saida.has(x.id)) {
        saida.add(x.id)
        fila.push(x.id)
      }
    }
  }
  return saida
}

/**
 * Mensagem de erro de pôr a unidade `id` (nula quando ainda não existe) abaixo de `novoPaiId`, ou null se pode.
 * Recusa pai inexistente na igreja, ela mesma e qualquer unidade abaixo dela.
 */
export function validarMovimento(unidades: Unidade[], id: string | null, novoPaiId: string | null): string | null {
  if (novoPaiId === null) return null
  if (!unidades.some((x) => x.id === novoPaiId)) return MSG_PAI_INEXISTENTE
  if (id === null) return null
  if (novoPaiId === id || descendentes(unidades, id).has(novoPaiId)) return MSG_CICLO
  return null
}

/** Ministérios ligados às unidades dadas ou a qualquer unidade abaixo delas. */
export function ministeriosAbaixo(unidades: Unidade[], ministerios: { id: string; unidadeId?: string | null }[], unidadeIds: string[]): string[] {
  const alcance = new Set<string>()
  for (const id of unidadeIds) {
    alcance.add(id)
    for (const d of descendentes(unidades, id)) alcance.add(d)
  }
  return ministerios.filter((m) => m.unidadeId != null && alcance.has(m.unidadeId)).map((m) => m.id)
}

/**
 * Escopo do líder, gêmeo de checkin.lidero (0015): os ministérios ligados diretamente a ele mais todos os
 * que estão abaixo das unidades que ele lidera.
 */
export function ministeriosLiderados(a: {
  diretos: string[]
  unidades: string[]
  todasUnidades: Unidade[]
  ministerios: { id: string; unidadeId?: string | null }[]
}): string[] {
  return [...new Set([...a.diretos, ...ministeriosAbaixo(a.todasUnidades, a.ministerios, a.unidades)])]
}

/** Erros do formulário de nível (o banco recusa nome repetido sem diferenciar caixa e ordem repetida). */
export function validarNivel(niveis: Nivel[], id: string | null, n: NovoNivel): string[] {
  if (n.nome.trim() === '') return ['Informe o nome do nível.']
  if (!Number.isInteger(n.ordem) || n.ordem < 1 || n.ordem > 99) return ['A ordem precisa ser um número inteiro de 1 a 99.']
  const outros = niveis.filter((x) => x.id !== id)
  if (outros.some((x) => chaveNome(x.nome) === chaveNome(n.nome))) return ['Já existe um nível com este nome.']
  if (outros.some((x) => x.ordem === n.ordem)) return ['Já existe um nível com esta ordem.']
  return []
}

/**
 * Caminho da unidade na árvore, da raiz até ela ("Campus Centro / Culto / Música"), para as listas de escolha,
 * onde o recuo não aparece. Termina mesmo com ciclo nos dados.
 */
export function caminhoDaUnidade(unidades: Unidade[], id: string): string {
  const nomes: string[] = []
  const vistos = new Set<string>()
  let atual = unidades.find((u) => u.id === id)
  while (atual && !vistos.has(atual.id)) {
    vistos.add(atual.id)
    nomes.unshift(atual.nome)
    const pai = atual.paiId
    atual = pai === null ? undefined : unidades.find((u) => u.id === pai)
  }
  return nomes.join(' / ')
}
