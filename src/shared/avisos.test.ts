import { describe, it, expect } from 'vitest'
import { chaveResumo, selecionarAvisos, type ItemAviso, type TipoAviso } from './avisos'
import { REGRAS_PADRAO, type Regras } from './regras'

// Avisos da versão 2. Os mesmos cenários, com as mesmas letras e os mesmos instantes, estão em
// supabase/tests/avisos.test.sql (avisos_a_enviar da 0014):
//  J. escalado  K. véspera  L. fuso de Manaus  M. entrada fora do local  N. reforço  O. resumo do líder.
// Domingo 13/12/2026, 19h em São Paulo = 22:00 UTC. Sábado 12/12, 18h em São Paulo = 21:00 UTC.
const u = (iso: string) => new Date(iso.replace(' ', 'T') + 'Z')

const A = 'igreja-a'
const C = 'igreja-c'
const E = 'igreja-e'
const regras = new Map<string, Regras>([
  [C, { ...REGRAS_PADRAO, avisoMin: 20, vesperaHora: 20 }],
])

function item(extra: Partial<ItemAviso> = {}): ItemAviso {
  return {
    id: 'item-1', igrejaId: A, eventoId: 'evento-1', ministerioId: 'louvor', fuso: 'America/Sao_Paulo', comUsuario: true,
    inicio: u('2026-12-13 22:00'), fim: u('2026-12-14 00:00'), entrada: 'aguardando', saida: 'aguardando',
    avisoEntradaEm: null, avisoSaidaEm: null, avisoEscaladoEm: u('2026-01-01 00:00'), avisoVesperaEm: null, avisoReforcoEm: null,
    criadoEm: u('2026-01-01 00:00'), escalaAlteradaEm: null, ...extra,
  }
}

/** Tipos pessoais devidos para o item (o resumo do líder tem testes próprios). */
const avisos = (i: ItemAviso, agora: string): TipoAviso[] =>
  selecionarAvisos(u(agora), [i], regras).filter((a) => a.itemId === i.id && a.tipo !== 'resumo_lider').map((a) => a.tipo).sort()

describe('J. escalado', () => {
  const novo = item({ avisoEscaladoEm: null, criadoEm: u('2026-12-10 12:00') })
  it('item novo recebe o aviso de escalado', () => expect(avisos(novo, '2026-12-12 13:00')).toEqual(['escalado']))
  it('um segundo antes de a janela de entrada abrir ainda é escalado', () => expect(avisos(novo, '2026-12-13 21:49:59')).toEqual(['escalado']))
  it('começa em minutos (janela de entrada aberta): só o aviso de entrada', () => expect(avisos(novo, '2026-12-13 21:50:00')).toEqual(['entrada']))
  it('depois do início não há aviso de escalado', () => expect(avisos(novo, '2026-12-13 22:00:01')).toEqual(['entrada']))
  it('com aviso_escalado_em preenchido não recebe de novo', () =>
    expect(avisos(item({ avisoEscaladoEm: u('2026-12-10 12:00') }), '2026-12-12 13:00')).toEqual([]))
  it('item criado para um horário que já passou não recebe nada', () => {
    const passado = item({ avisoEscaladoEm: null, inicio: u('2026-12-13 20:00'), fim: u('2026-12-13 21:00'), criadoEm: u('2026-12-13 23:00') })
    expect(avisos(passado, '2026-12-13 23:00')).toEqual([])
  })
})

describe('K. véspera', () => {
  const antigo = item({ criadoEm: u('2026-12-01 12:00') })
  it('17:59:59 locais não', () => expect(avisos(antigo, '2026-12-12 20:59:59')).toEqual([]))
  it('18:00 locais sim', () => expect(avisos(antigo, '2026-12-12 21:00:00')).toEqual(['vespera']))
  it('23:59:59 locais ainda sim', () => expect(avisos(antigo, '2026-12-13 02:59:59')).toEqual(['vespera']))
  it('no próprio dia não há véspera', () => expect(avisos(antigo, '2026-12-13 03:00:00')).toEqual([]))
  it('com aviso_vespera_em preenchido não recebe de novo', () =>
    expect(avisos(item({ criadoEm: u('2026-12-01 12:00'), avisoVesperaEm: u('2026-12-12 21:00') }), '2026-12-12 22:00')).toEqual([]))
  it('criado 11 h antes da hora da véspera: não recebe às 18:00 nem mais tarde', () => {
    const recente = item({ criadoEm: u('2026-12-12 10:00') })
    expect(avisos(recente, '2026-12-12 21:00')).toEqual([])
    expect(avisos(recente, '2026-12-13 01:00')).toEqual([])
  })
  it('criado exatamente 12 h antes da hora da véspera: recebe', () =>
    expect(avisos(item({ criadoEm: u('2026-12-12 09:00') }), '2026-12-12 21:00')).toEqual(['vespera']))
  it('alterado há menos de 12 h: não recebe', () =>
    expect(avisos(item({ criadoEm: u('2026-12-01 12:00'), escalaAlteradaEm: u('2026-12-12 15:00') }), '2026-12-12 21:00')).toEqual([]))
  it('hora da véspera 20: 19:59:59 não, 20:00 sim', () => {
    const c = item({ igrejaId: C, criadoEm: u('2026-12-01 12:00') })
    expect(avisos(c, '2026-12-12 22:59:59')).toEqual([])
    expect(avisos(c, '2026-12-12 23:00:00')).toEqual(['vespera'])
  })
})

describe('L. véspera no fuso da igreja (Manaus, UTC-4)', () => {
  const manaus = item({ igrejaId: E, fuso: 'America/Manaus', inicio: u('2026-12-13 23:00'), fim: u('2026-12-14 01:00'), criadoEm: u('2026-12-01 12:00') })
  it('18h em São Paulo é 17h em Manaus: ainda não', () => expect(avisos(manaus, '2026-12-12 21:00:00')).toEqual([]))
  it('17:59:59 em Manaus: ainda não', () => expect(avisos(manaus, '2026-12-12 21:59:59')).toEqual([]))
  it('18:00 em Manaus: sim', () => expect(avisos(manaus, '2026-12-12 22:00:00')).toEqual(['vespera']))
  it('já é domingo em São Paulo, mas 23:30 de sábado em Manaus: sim', () => expect(avisos(manaus, '2026-12-13 03:30:00')).toEqual(['vespera']))
  it('meia-noite em Manaus: não', () => expect(avisos(manaus, '2026-12-13 04:00:00')).toEqual([]))
  it('fuso inválido vale como São Paulo', () =>
    expect(avisos(item({ fuso: 'Lugar/Inexistente', criadoEm: u('2026-12-01 12:00') }), '2026-12-12 21:00')).toEqual(['vespera']))
})

describe('M. entrada para quem tocou fora do local', () => {
  it('fora do local sem aviso de entrada recebe', () => expect(avisos(item({ entrada: 'fora_do_local' }), '2026-12-13 21:50')).toEqual(['entrada']))
})

describe('N. reforço', () => {
  const avisado = item({ avisoEntradaEm: u('2026-12-13 21:50') })
  it('antes do início não há reforço', () => expect(avisos(avisado, '2026-12-13 21:59:59')).toEqual([]))
  it('no início, reforço', () => expect(avisos(avisado, '2026-12-13 22:00:00')).toEqual(['reforco']))
  it('no fechamento, ainda reforço', () => expect(avisos(avisado, '2026-12-13 23:00:00')).toEqual(['reforco']))
  it('depois do fechamento, não', () => expect(avisos(avisado, '2026-12-13 23:00:01')).toEqual([]))
  it('com aviso_reforco_em preenchido não recebe de novo', () =>
    expect(avisos(item({ avisoEntradaEm: u('2026-12-13 21:50'), avisoReforcoEm: u('2026-12-13 22:00') }), '2026-12-13 22:10')).toEqual([]))
  it('fora do local também recebe reforço', () =>
    expect(avisos(item({ entrada: 'fora_do_local', avisoEntradaEm: u('2026-12-13 21:50') }), '2026-12-13 22:00')).toEqual(['reforco']))
  it('quem já chegou não recebe reforço', () =>
    expect(avisos(item({ entrada: 'presente', avisoEntradaEm: u('2026-12-13 21:50') }), '2026-12-13 22:00')).toEqual([]))
  it('aviso de entrada há menos de 5 min: ainda não; há 5 min: reforço', () => {
    const recente = item({ avisoEntradaEm: u('2026-12-13 21:58') })
    expect(avisos(recente, '2026-12-13 22:02:59')).toEqual([])
    expect(avisos(recente, '2026-12-13 22:03:00')).toEqual(['reforco'])
  })
  it('sem aviso de entrada enviado, sai só o de entrada', () => expect(avisos(item(), '2026-12-13 22:00')).toEqual(['entrada']))
})

describe('O. resumo do líder', () => {
  // vínculos inativos ficam de fora antes da seleção (como no banco); o de Fabio não tem usuário
  const grupo = [
    item({ id: '69000000-0000-0000-0000-000000000002', eventoId: 'familia', entrada: 'presente' }),
    item({ id: '69000000-0000-0000-0000-000000000003', eventoId: 'familia', comUsuario: false }),
  ]
  const resumos = (agora: string, enviados = new Set<string>()) =>
    selecionarAvisos(u(agora), grupo, regras, enviados).filter((a) => a.tipo === 'resumo_lider')

  it('antes do início não há resumo', () => expect(resumos('2026-12-13 21:59:59')).toEqual([]))
  it('no início, um resumo pelo item de menor id, com o ministério', () =>
    expect(resumos('2026-12-13 22:00:00')).toEqual([{ itemId: '69000000-0000-0000-0000-000000000002', tipo: 'resumo_lider', ministerioId: 'louvor' }]))
  it('30 min depois do início ainda sai; depois, não', () => {
    expect(resumos('2026-12-13 22:30:00')).toHaveLength(1)
    expect(resumos('2026-12-13 22:30:01')).toEqual([])
  })
  it('depois de gravado em resumos_lider, não sai de novo', () =>
    expect(resumos('2026-12-13 22:10', new Set([chaveResumo('familia', 'louvor', u('2026-12-13 22:00'))]))).toEqual([]))
  it('vínculo sem usuário não recebe aviso pessoal, mas conta no resumo', () => {
    const devidos = selecionarAvisos(u('2026-12-13 21:50'), grupo, regras)
    expect(devidos.filter((a) => a.itemId === '69000000-0000-0000-0000-000000000003')).toEqual([])
  })
})
