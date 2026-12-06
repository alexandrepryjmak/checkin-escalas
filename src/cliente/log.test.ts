import { describe, it, expect } from 'vitest'
import { definirContextoLog, registrarAcaoSemFalhar } from './log'
import type { Dados } from './dados'

describe('registrarAcaoSemFalhar', () => {
  it('devolve aviso em vez de lançar quando o registro falha', async () => {
    const dados = { registrarAcao: async () => { throw new Error('rede') } } as unknown as Dados
    definirContextoLog(dados, 'igreja')
    expect(await registrarAcaoSemFalhar('Escala criada', 'x')).toContain('não foi possível registrá-la')
    definirContextoLog(dados, null)
    expect(await registrarAcaoSemFalhar('Escala criada', 'x')).toContain('não foi possível registrá-la')
  })
  it('devolve nulo quando registra', async () => {
    const dados = { registrarAcao: async () => {} } as unknown as Dados
    definirContextoLog(dados, 'igreja')
    expect(await registrarAcaoSemFalhar('a', 'b')).toBeNull()
  })
})
