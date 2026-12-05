import { describe, it, expect, vi, beforeEach } from 'vitest'

type Chamada = { tabela: string; filtros: string[]; args: unknown[][]; de?: number; ate?: number }
const chamadas: Chamada[] = []
let tabelas: Record<string, Record<string, unknown>[]> = {}
const canais: { filtro: unknown; removido: boolean; aoMudar: () => void }[] = []

function consulta(tabela: string) {
  const c: Chamada = { tabela, filtros: [], args: [] }
  chamadas.push(c)
  const b: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'gte', 'lt', 'in', 'order']) b[m] = (...a: unknown[]) => { c.filtros.push(`${m}:${String(a[0])}`); c.args.push(a); return b }
  b.range = (de: number, ate: number) => { c.de = de; c.ate = ate; return b }
  b.maybeSingle = async () => ({ data: null, error: null })
  b.single = async () => ({ data: { fuso: 'America/Sao_Paulo' }, error: null })
  b.then = (resolve: (v: unknown) => unknown) => {
    const todas = tabelas[tabela] ?? []
    // o servidor devolve no máximo 1000 linhas por pedido
    const fatia = c.de === undefined ? todas : todas.slice(c.de, Math.min(c.ate! + 1, c.de + 1000))
    return Promise.resolve({ data: fatia, error: null }).then(resolve)
  }
  return b
}

vi.mock('./supabase', () => ({
  ESQUEMA: 'checkin',
  obterCliente: () => ({
    from: consulta,
    channel: () => {
      const canal = { filtro: null as unknown, removido: false, aoMudar: () => {} }
      canais.push(canal)
      const api = {
        on(_tipo: string, filtro: unknown, cb: () => void) { canal.filtro = filtro; canal.aoMudar = cb; return api },
        subscribe() { return api },
      }
      return api
    },
    removeChannel: (api: unknown) => { void api; canais[canais.length - 1].removido = true },
  }),
}))

import { dadosSupabase } from './dadosSupabase'

const linhaItem = (n: number) => ({
  id: `i${n}`, evento_id: 'e', ministerio_id: 'm', vinculo_id: 'v', local_id: 'l',
  inicio: '2027-01-10T21:00:00Z', fim: '2027-01-10T23:00:00Z', entrada: 'fora_do_local', saida: 'aguardando',
})

beforeEach(() => {
  chamadas.length = 0
  canais.length = 0
  tabelas = {}
})

describe('dadosSupabase.listarPresenca', () => {
  const de = new Date('2027-01-10T03:00:00Z')
  const ate = new Date('2027-01-11T03:00:00Z')

  it('lê os registros só pela visão registros_visiveis e entrega o ponto quando o banco o devolve', async () => {
    tabelas.itens_escala = [linhaItem(1)]
    tabelas.registros_visiveis = [
      { id: 'r1', item_id: 'i1', tipo: 'entrada', em: '2027-01-10T20:50:00Z', distancia_m: 1998, lat: -26.2613, lng: -48.6384 },
    ]
    const r = await dadosSupabase.listarPresenca('igreja', de, ate)
    expect(chamadas.map((c) => c.tabela)).not.toContain('registros')
    expect(chamadas.map((c) => c.tabela)).toContain('registros_visiveis')
    expect(r.itens[0]).toMatchObject({ distanciaM: 1998, ponto: { lat: -26.2613, lng: -48.6384 } })
    expect(r.itens[0].entradaEm).toEqual(new Date('2027-01-10T20:50:00Z'))
  })

  it('lat e lng nulos (perfil sem permissão) não geram ponto', async () => {
    tabelas.itens_escala = [linhaItem(1)]
    tabelas.registros_visiveis = [{ id: 'r1', item_id: 'i1', tipo: 'entrada', em: '2027-01-10T20:50:00Z', distancia_m: 1998, lat: null, lng: null }]
    expect((await dadosSupabase.listarPresenca('igreja', de, ate)).itens[0].ponto).toBeNull()
  })

  it('o último registro de entrada vale: quem entrou depois no raio já não tem ponto', async () => {
    tabelas.itens_escala = [linhaItem(1)]
    tabelas.registros_visiveis = [
      { id: 'r1', item_id: 'i1', tipo: 'entrada', em: '2027-01-10T20:50:00Z', distancia_m: 1998, lat: -26.2613, lng: -48.6384 },
      { id: 'r2', item_id: 'i1', tipo: 'entrada', em: '2027-01-10T21:05:00Z', distancia_m: 0, lat: null, lng: null },
    ]
    expect((await dadosSupabase.listarPresenca('igreja', de, ate)).itens[0]).toMatchObject({ ponto: null, distanciaM: 0 })
  })

  it('pagina em vez de cortar: 2.300 itens chegam inteiros', async () => {
    tabelas.itens_escala = Array.from({ length: 2300 }, (_, n) => linhaItem(n))
    const r = await dadosSupabase.listarPresenca('igreja', de, ate, { registros: false })
    expect(r.itens).toHaveLength(2300)
    expect(chamadas.filter((c) => c.tabela === 'itens_escala').map((c) => c.de)).toEqual([0, 1000, 2000])
  })

  it('com ministerioIds (líder) o filtro vai na consulta, não depois', async () => {
    tabelas.itens_escala = [linhaItem(1)]
    await dadosSupabase.listarPresenca('igreja', de, ate, { registros: false, ministerioIds: ['m1', 'm2'] })
    const c = chamadas.find((x) => x.tabela === 'itens_escala')!
    expect(c.filtros).toContain('in:ministerio_id')
    expect(c.args).toContainEqual(['ministerio_id', ['m1', 'm2']])
  })

  it('líder sem ministérios: lista vazia sem consultar os itens', async () => {
    tabelas.itens_escala = [linhaItem(1)]
    const r = await dadosSupabase.listarPresenca('igreja', de, ate, { registros: true, ministerioIds: [] })
    expect(r.itens).toEqual([])
    expect(chamadas.map((x) => x.tabela)).not.toContain('itens_escala')
  })

  it('sem ministerioIds (admin, consulta) não filtra por ministério', async () => {
    await dadosSupabase.listarPresenca('igreja', de, ate, { registros: false })
    expect(chamadas.find((x) => x.tabela === 'itens_escala')!.filtros).not.toContain('in:ministerio_id')
  })

  it('sem registros (relatório) não consulta registros nenhum', async () => {
    tabelas.itens_escala = [linhaItem(1)]
    await dadosSupabase.listarPresenca('igreja', de, ate, { registros: false })
    expect(chamadas.map((c) => c.tabela)).not.toContain('registros_visiveis')
    expect(chamadas.map((c) => c.tabela)).not.toContain('registros')
  })

  it('limita o período no banco por início, com ponta final exclusiva', async () => {
    await dadosSupabase.listarPresenca('igreja', de, ate, { registros: false })
    const f = chamadas.find((c) => c.tabela === 'itens_escala')!.filtros
    expect(f).toContain('gte:inicio')
    expect(f).toContain('lt:inicio')
    expect(f).toContain('eq:igreja_id')
  })
})

describe('dadosSupabase.assinarItens', () => {
  it('assina as mudanças de itens_escala da igreja e cancela ao sair', () => {
    let avisos = 0
    const cancelar = dadosSupabase.assinarItens('igreja-1', () => avisos++)
    expect(canais[0].filtro).toEqual({ event: '*', schema: 'checkin', table: 'itens_escala', filter: 'igreja_id=eq.igreja-1' })
    canais[0].aoMudar()
    expect(avisos).toBe(1)
    cancelar()
    expect(canais[0].removido).toBe(true)
  })
})
