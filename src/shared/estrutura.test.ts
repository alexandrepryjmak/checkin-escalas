import { describe, it, expect } from 'vitest'
import {
  achatarArvore,
  caminhoDaUnidade,
  descendentes,
  ministeriosAbaixo,
  ministeriosLiderados,
  montarArvore,
  MSG_CICLO,
  MSG_PAI_INEXISTENTE,
  validarMovimento,
  validarNivel,
  type Unidade,
} from './estrutura'

// Campus Centro > Culto > Música, Técnica ; Campus Centro > Acolhimento ; Campus Norte (sem filhos)
const u = (id: string, paiId: string | null, nome = id): Unidade => ({ id, nivelId: 'n', paiId, nome })
const UNIDADES: Unidade[] = [
  u('centro', null, 'Campus Centro'),
  u('norte', null, 'Campus Norte'),
  u('culto', 'centro', 'Culto'),
  u('acolhimento', 'centro', 'Acolhimento'),
  u('musica', 'culto', 'Música'),
  u('tecnica', 'culto', 'Técnica'),
]
const MINISTERIOS = [
  { id: 'louvor', nome: 'Louvor', unidadeId: 'musica' },
  { id: 'midia', nome: 'Mídia', unidadeId: 'tecnica' },
  { id: 'recepcao', nome: 'Recepção', unidadeId: 'acolhimento' },
  { id: 'kids', nome: 'Kids', unidadeId: null },
]

describe('montarArvore', () => {
  it('monta as raízes e os filhos em ordem alfabética', () => {
    const arvore = montarArvore(UNIDADES)
    expect(arvore.map((n) => n.unidade.nome)).toEqual(['Campus Centro', 'Campus Norte'])
    expect(arvore[0].filhos.map((n) => n.unidade.nome)).toEqual(['Acolhimento', 'Culto'])
    expect(arvore[0].filhos[1].filhos.map((n) => n.unidade.nome)).toEqual(['Música', 'Técnica'])
  })
  it('unidade cujo pai não está na lista vira raiz', () => {
    const arvore = montarArvore([u('a', 'sumiu', 'A'), u('b', 'a', 'B')])
    expect(arvore.map((n) => n.unidade.id)).toEqual(['a'])
    expect(arvore[0].filhos.map((n) => n.unidade.id)).toEqual(['b'])
  })
  it('não entra em laço se os dados vierem com ciclo', () => {
    const arvore = montarArvore([u('a', 'b'), u('b', 'a'), u('c', null)])
    expect(achatarArvore(arvore).map((l) => l.unidade.id).sort()).toEqual(['a', 'b', 'c'])
  })
  it('lista vazia dá árvore vazia', () => {
    expect(montarArvore([])).toEqual([])
  })
})

describe('achatarArvore', () => {
  it('uma linha por unidade, com a profundidade para recuar', () => {
    const linhas = achatarArvore(montarArvore(UNIDADES)).map((l) => `${l.profundidade}:${l.unidade.nome}`)
    expect(linhas).toEqual(['0:Campus Centro', '1:Acolhimento', '1:Culto', '2:Música', '2:Técnica', '0:Campus Norte'])
  })
})

describe('descendentes', () => {
  it('traz tudo o que está abaixo, sem a própria unidade', () => {
    expect([...descendentes(UNIDADES, 'centro')].sort()).toEqual(['acolhimento', 'culto', 'musica', 'tecnica'])
    expect([...descendentes(UNIDADES, 'culto')].sort()).toEqual(['musica', 'tecnica'])
    expect([...descendentes(UNIDADES, 'musica')]).toEqual([])
  })
  it('termina mesmo com ciclo nos dados', () => {
    expect([...descendentes([u('a', 'b'), u('b', 'a')], 'a')].sort()).toEqual(['b'])
  })
})

describe('validarMovimento', () => {
  it('aceita ir para a raiz ou para outro ramo', () => {
    expect(validarMovimento(UNIDADES, 'culto', null)).toBeNull()
    expect(validarMovimento(UNIDADES, 'culto', 'norte')).toBeNull()
    expect(validarMovimento(UNIDADES, 'musica', 'acolhimento')).toBeNull()
  })
  it('recusa ficar abaixo de si mesma ou de quem está abaixo dela', () => {
    expect(validarMovimento(UNIDADES, 'culto', 'culto')).toBe(MSG_CICLO)
    expect(validarMovimento(UNIDADES, 'centro', 'musica')).toBe(MSG_CICLO)
    expect(validarMovimento(UNIDADES, 'culto', 'tecnica')).toBe(MSG_CICLO)
  })
  it('recusa pai que não existe na igreja', () => {
    expect(validarMovimento(UNIDADES, 'culto', 'outra-igreja')).toBe(MSG_PAI_INEXISTENTE)
  })
  it('unidade nova (sem id) pode ir para qualquer pai existente', () => {
    expect(validarMovimento(UNIDADES, null, 'musica')).toBeNull()
  })
})

describe('ministeriosAbaixo', () => {
  it('quem está na unidade ou em qualquer unidade abaixo', () => {
    expect(ministeriosAbaixo(UNIDADES, MINISTERIOS, ['centro']).sort()).toEqual(['louvor', 'midia', 'recepcao'])
    expect(ministeriosAbaixo(UNIDADES, MINISTERIOS, ['culto']).sort()).toEqual(['louvor', 'midia'])
    expect(ministeriosAbaixo(UNIDADES, MINISTERIOS, ['musica'])).toEqual(['louvor'])
    expect(ministeriosAbaixo(UNIDADES, MINISTERIOS, ['norte'])).toEqual([])
    expect(ministeriosAbaixo(UNIDADES, MINISTERIOS, [])).toEqual([])
  })
})

describe('ministeriosLiderados', () => {
  it('une os ministérios ligados diretamente aos que estão abaixo das unidades lideradas, sem repetir', () => {
    expect(ministeriosLiderados({ diretos: ['kids', 'louvor'], unidades: ['culto'], todasUnidades: UNIDADES, ministerios: MINISTERIOS }).sort()).toEqual(['kids', 'louvor', 'midia'])
  })
  it('liderar a raiz dá todos os ministérios abaixo dela, e não os do lado', () => {
    expect(ministeriosLiderados({ diretos: [], unidades: ['musica'], todasUnidades: UNIDADES, ministerios: MINISTERIOS })).toEqual(['louvor'])
    expect(ministeriosLiderados({ diretos: [], unidades: ['centro'], todasUnidades: UNIDADES, ministerios: MINISTERIOS }).sort()).toEqual(['louvor', 'midia', 'recepcao'])
  })
})

describe('validarNivel', () => {
  const niveis = [{ id: 'a', nome: 'Campus', ordem: 1 }, { id: 'b', nome: 'Área', ordem: 2 }]
  it('pede nome e ordem inteira de 1 a 99', () => {
    expect(validarNivel(niveis, null, { nome: ' ', ordem: 3 })).toEqual(['Informe o nome do nível.'])
    expect(validarNivel(niveis, null, { nome: 'Equipe', ordem: 0 })).toEqual(['A ordem precisa ser um número inteiro de 1 a 99.'])
    expect(validarNivel(niveis, null, { nome: 'Equipe', ordem: 1.5 })).toEqual(['A ordem precisa ser um número inteiro de 1 a 99.'])
    expect(validarNivel(niveis, null, { nome: 'Equipe', ordem: 3 })).toEqual([])
  })
  it('recusa nome ou ordem repetidos, sem diferenciar caixa', () => {
    expect(validarNivel(niveis, null, { nome: ' campus ', ordem: 3 })).toEqual(['Já existe um nível com este nome.'])
    expect(validarNivel(niveis, null, { nome: 'Equipe', ordem: 2 })).toEqual(['Já existe um nível com esta ordem.'])
    expect(validarNivel(niveis, 'b', { nome: 'Área', ordem: 2 })).toEqual([])
  })
})

describe('caminhoDaUnidade', () => {
  it('da raiz até a unidade, separado por barra', () => {
    expect(caminhoDaUnidade(UNIDADES, 'musica')).toBe('Campus Centro / Culto / Música')
    expect(caminhoDaUnidade(UNIDADES, 'norte')).toBe('Campus Norte')
    expect(caminhoDaUnidade(UNIDADES, 'sumiu')).toBe('')
  })
  it('termina com ciclo nos dados', () => {
    expect(caminhoDaUnidade([u('a', 'b', 'A'), u('b', 'a', 'B')], 'a')).toBe('B / A')
  })
})
