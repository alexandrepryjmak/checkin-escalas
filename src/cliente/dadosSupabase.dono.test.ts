import { describe, it, expect, vi, beforeEach } from 'vitest'

const rpc = vi.fn()
const ordem = vi.fn()
const selecionar = vi.fn()
vi.mock('./supabase', () => ({
  ESQUEMA: 'checkin',
  obterCliente: () => ({
    rpc,
    from: (t: string) => ({ select: (c: string) => { selecionar(t, c); return { order: ordem } } }),
  }),
}))

import { dadosSupabase } from './dadosSupabase'

beforeEach(() => {
  rpc.mockReset()
  ordem.mockReset()
  selecionar.mockReset()
})

describe('dadosSupabase, dono da plataforma', () => {
  it('criarIgreja normaliza o e-mail e devolve o id', async () => {
    rpc.mockResolvedValue({ data: 'id-novo', error: null })
    const id = await dadosSupabase.criarIgreja({ nome: ' Igreja Exemplo ', cidade: ' Cidade ', fuso: 'America/Sao_Paulo', emailAdmin: ' Ana@Exemplo.COM ' })
    expect(id).toBe('id-novo')
    expect(rpc).toHaveBeenCalledWith('criar_igreja', { p_nome: 'Igreja Exemplo', p_cidade: 'Cidade', p_fuso: 'America/Sao_Paulo', p_email_admin: 'ana@exemplo.com' })
  })
  it('mostra a mensagem clara do banco para dado inválido e uma frase própria para quem não é dono', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: 'Fuso horário inválido' } })
    await expect(dadosSupabase.criarIgreja({ nome: 'X', cidade: '', fuso: 'Marte/Olimpo', emailAdmin: 'a@exemplo.com' })).rejects.toThrow('Fuso horário inválido')
    rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'permission denied for function criar_igreja' } })
    await expect(dadosSupabase.definirIgrejaAtiva('i', false)).rejects.toThrow('Sem permissão para esta ação')
    rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'O dono da plataforma não pode ser administrador de uma igreja' } })
    await expect(dadosSupabase.convidarAdmin('i', 'dono@plataforma.com')).rejects.toThrow('O dono da plataforma não pode ser administrador de uma igreja')
  })
  it('convidarAdmin e definirIgrejaAtiva chamam as funções com os argumentos certos', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    await dadosSupabase.convidarAdmin('i1', ' Outro@Exemplo.com ')
    expect(rpc).toHaveBeenCalledWith('convidar_admin', { p_igreja: 'i1', p_email: 'outro@exemplo.com' })
    await dadosSupabase.definirIgrejaAtiva('i1', true)
    expect(rpc).toHaveBeenCalledWith('definir_igreja_ativa', { p_igreja: 'i1', p_ativa: true })
  })
  it('lerNumerosGerais traduz as colunas e só repassa contagens', async () => {
    rpc.mockResolvedValue({ data: [{ igreja_id: 'i1', igreja: 'Igreja Exemplo', cidade: null, ativa: true, pessoas: 3, escalas_30d: 4, checkins_30d: 5 }], error: null })
    expect(await dadosSupabase.lerNumerosGerais()).toEqual([{ igrejaId: 'i1', igreja: 'Igreja Exemplo', cidade: '', ativa: true, pessoas: 3, escalas30d: 4, checkins30d: 5 }])
    expect(rpc).toHaveBeenCalledWith('numeros_gerais')
  })
  it('listarIgrejas lê só as colunas da igreja', async () => {
    ordem.mockResolvedValue({ data: [{ id: 'i1', nome: 'Igreja Exemplo', cidade: null, fuso: 'America/Manaus', ativa: false }], error: null })
    expect(await dadosSupabase.listarIgrejas()).toEqual([{ id: 'i1', nome: 'Igreja Exemplo', cidade: '', fuso: 'America/Manaus', ativa: false }])
    expect(selecionar).toHaveBeenCalledWith('igrejas', 'id, nome, cidade, fuso, ativa')
  })
})
