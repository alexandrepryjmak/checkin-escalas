import { describe, it, expect, vi } from 'vitest'
import { criarBancoAvisosSupabase } from '../src/servidor/bancoAvisosSupabase'

describe('bancoAvisosSupabase.marcarAvisoTeste', () => {
  it('usa o relógio do banco: não manda p_agora, só o usuário', async () => {
    const rpc = vi.fn(async () => ({ data: 0, error: null }))
    const banco = criarBancoAvisosSupabase({ rpc } as unknown as Parameters<typeof criarBancoAvisosSupabase>[0])
    expect(await banco.marcarAvisoTeste('usuario-1', new Date('2000-01-01T00:00:00Z'))).toBe(0)
    expect(rpc).toHaveBeenCalledWith('marcar_aviso_teste', { p_usuario: 'usuario-1' })
  })
  it('devolve os segundos que faltam', async () => {
    const rpc = vi.fn(async () => ({ data: 17, error: null }))
    const banco = criarBancoAvisosSupabase({ rpc } as unknown as Parameters<typeof criarBancoAvisosSupabase>[0])
    expect(await banco.marcarAvisoTeste('usuario-1', new Date())).toBe(17)
  })
})
