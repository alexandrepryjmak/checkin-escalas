import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MSG_CICLO, MSG_LIDER_PERFIL } from '../shared/estrutura'

// Cada pedido devolve a próxima resposta da fila: { data, error }.
let respostas: { data: unknown; error: { message: string; code?: string } | null }[] = []
const chamadas: { tabela: string; metodos: string[] }[] = []

function consulta(tabela: string) {
  const c = { tabela, metodos: [] as string[] }
  chamadas.push(c)
  const b: Record<string, unknown> = {}
  for (const m of ['select', 'insert', 'update', 'delete', 'upsert', 'eq', 'in', 'order', 'gte', 'lte', 'range']) b[m] = (..._a: unknown[]) => { c.metodos.push(m); return b }
  const proxima = () => respostas.shift() ?? { data: [], error: null }
  b.single = async () => proxima()
  b.then = (resolve: (v: unknown) => unknown) => Promise.resolve(proxima()).then(resolve)
  return b
}

vi.mock('./supabase', () => ({ ESQUEMA: 'checkin', obterCliente: () => ({ from: consulta }) }))

import { dadosSupabase } from './dadosSupabase'

const fk = (restricao: string) => ({ code: '23503', message: `insert or update on table "x" violates foreign key constraint "${restricao}"` })
const item = { eventoId: 'e', ministerioId: 'm', vinculoId: 'v', localId: 'l', inicio: new Date('2030-01-01T10:00:00Z'), fim: new Date('2030-01-01T12:00:00Z') }

beforeEach(() => {
  respostas = []
  chamadas.length = 0
})

describe('dadosSupabase: erros da estrutura pela causa certa', () => {
  it('chave de função e de tipo de escala do item têm mensagens próprias; outra chave não vira mensagem de função', async () => {
    respostas = [{ data: null, error: fk('itens_escala_funcao_fk') }]
    await expect(dadosSupabase.criarItensEscala('g', [item])).rejects.toThrow('A função escolhida não é deste ministério.')
    respostas = [{ data: null, error: fk('itens_escala_tipo_escala_fk') }]
    await expect(dadosSupabase.criarItensEscala('g', [item])).rejects.toThrow('O tipo de escala escolhido não existe nesta igreja.')
    respostas = [{ data: null, error: fk('itens_escala_evento_id_igreja_id_fkey') }]
    await expect(dadosSupabase.criarItensEscala('g', [item])).rejects.not.toThrow('A função escolhida')
  })

  it('liderança: perfil (23514) e pessoa de outra igreja (23503) com mensagens diferentes', async () => {
    respostas = [{ data: null, error: { code: '23514', message: MSG_LIDER_PERFIL } }]
    await expect(dadosSupabase.adicionarLideranca('g', 'u', 'v')).rejects.toThrow(MSG_LIDER_PERFIL)
    respostas = [{ data: null, error: fk('liderancas_vinculo_id_igreja_id_fkey') }]
    await expect(dadosSupabase.adicionarLideranca('g', 'u', 'v')).rejects.toThrow('A pessoa não é desta igreja.')
  })

  it('23514 do gatilho passa a mensagem; outra checagem não é mostrada como se fosse do gatilho', async () => {
    respostas = [{ data: null, error: { code: '23514', message: MSG_CICLO } }]
    await expect(dadosSupabase.atualizarUnidade('u', { nome: 'A', nivelId: 'n', paiId: 'p' })).rejects.toThrow(MSG_CICLO)
    respostas = [{ data: null, error: { code: '23514', message: 'new row violates check constraint "unidades_nome_check"' } }]
    await expect(dadosSupabase.atualizarUnidade('u', { nome: 'A', nivelId: 'n', paiId: 'p' })).rejects.toThrow(/^unidades: /)
  })

  it('exclusão barrada pela segurança (nenhuma linha apagada) avisa sem permissão, como na demonstração', async () => {
    for (const excluir of [
      () => dadosSupabase.excluirNivel('x'),
      () => dadosSupabase.excluirUnidade('x'),
      () => dadosSupabase.removerLideranca('x'),
      () => dadosSupabase.excluirFuncao('x'),
      () => dadosSupabase.excluirTipo('evento', 'x'),
    ]) {
      respostas = [{ data: [], error: null }]
      await expect(excluir()).rejects.toThrow('Sem permissão para esta ação')
    }
    expect(chamadas.every((c) => c.metodos.includes('select'))).toBe(true)
    respostas = [{ data: [{ id: 'x' }], error: null }]
    await expect(dadosSupabase.excluirFuncao('x')).resolves.toBeUndefined()
  })

  it('definirTipoDoEvento grava a coluna e avisa quando a segurança não deixa', async () => {
    respostas = [{ data: [{ id: 'e' }], error: null }]
    await expect(dadosSupabase.definirTipoDoEvento('e', 't')).resolves.toBeUndefined()
    respostas = [{ data: [], error: null }]
    await expect(dadosSupabase.definirTipoDoEvento('e', null)).rejects.toThrow('Sem permissão')
  })
})

describe('dadosSupabase.listarTotaisMensais', () => {
  it('lê totais_mensais pelo período, filtra os ministérios do líder e converte as colunas', async () => {
    respostas = [{ data: [{ mes: '2025-12-01', ministerio_id: 'm', ministerio_nome: 'Louvor', tipo_evento_nome: null, tipo_escala_nome: 'Regular', local_nome: 'Templo', funcao_nome: 'Vocal', escalados: 5, no_horario: 3, depois_do_inicio: 1, fora_do_local: 0, sem_confirmacao: 1 }], error: null }]
    const t = await dadosSupabase.listarTotaisMensais('g', '2025-12-01', '2026-11-01', { ministerioIds: ['m'] })
    expect(t).toEqual([{ mes: '2025-12-01', ministerioId: 'm', ministerioNome: 'Louvor', tipoEventoNome: null, tipoEscalaNome: 'Regular', localNome: 'Templo', funcaoNome: 'Vocal', escalados: 5, noHorario: 3, depoisDoInicio: 1, foraDoLocal: 0, semConfirmacao: 1 }])
    expect(chamadas[0].tabela).toBe('totais_mensais')
    expect(chamadas[0].metodos).toEqual(expect.arrayContaining(['select', 'eq', 'gte', 'lte', 'in', 'order', 'range']))
  })
  it('líder sem ministério não consulta', async () => {
    expect(await dadosSupabase.listarTotaisMensais('g', '2025-12-01', '2026-11-01', { ministerioIds: [] })).toEqual([])
    expect(chamadas).toHaveLength(0)
  })
})
