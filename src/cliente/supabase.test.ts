import { describe, it, expect } from 'vitest'
import { criarCliente, ESQUEMA } from './supabase'

describe('criarCliente', () => {
  it('usa o esquema checkin', () => {
    expect(ESQUEMA).toBe('checkin')
    const cliente = criarCliente('https://exemplo.supabase.co', 'chave-de-teste')
    expect(cliente).toBeDefined()
  })
})
