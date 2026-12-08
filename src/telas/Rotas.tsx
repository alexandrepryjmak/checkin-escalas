import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { CAMINHO_CONFIGURACOES, CAMINHO_ESCALAS, CAMINHO_IGREJAS, CAMINHO_NUMEROS, CAMINHO_MINHAS_ESCALAS, CAMINHO_INDICADORES, CAMINHO_PAINEL, CAMINHO_RELATORIOS, type ItemMenu } from './menus'
import { Pagina } from './componentes/Pagina'
import { Historico } from './voluntario/Historico'
import { Inicio } from './voluntario/Inicio'
import { Instalar } from './voluntario/Instalar'
import { Perfil } from './voluntario/Perfil'

// a área do administrador (mapa, planilhas) é pesada: só baixa quando o admin abre Configurações
const Escalas = lazy(() => import('./gestao/Escalas').then((m) => ({ default: m.Escalas })))
const PainelEvento = lazy(() => import('./gestao/PainelEvento').then((m) => ({ default: m.PainelEvento })))
// painel e relatórios: gráficos e exportações, só para quem tem perfil de gestão (fora do cache do celular)
const PainelIndicadores = lazy(() => import('./gestao/PainelIndicadores').then((m) => ({ default: m.PainelIndicadores })))
const Relatorios = lazy(() => import('./gestao/Relatorios').then((m) => ({ default: m.Relatorios })))
const Igrejas = lazy(() => import('./dono/Igrejas').then((m) => ({ default: m.Igrejas })))
const Numeros = lazy(() => import('./dono/Numeros').then((m) => ({ default: m.Numeros })))
const Configuracoes = lazy(() => import('./config/Configuracoes').then((m) => ({ default: m.Configuracoes })))

function elemento(item: ItemMenu) {
  if (item.caminho === '/' || item.caminho === CAMINHO_MINHAS_ESCALAS) return <Inicio />
  if (item.caminho === '/perfil') return <Perfil />
  if (item.caminho === '/historico') return <Historico />
  if (item.caminho === CAMINHO_ESCALAS) {
    return (
      <Suspense fallback={<p>Carregando.</p>}>
        <Escalas />
      </Suspense>
    )
  }
  if (item.caminho === CAMINHO_PAINEL) {
    return (
      <Suspense fallback={<p>Carregando.</p>}>
        <PainelEvento />
      </Suspense>
    )
  }
  if (item.caminho === CAMINHO_INDICADORES) {
    return (
      <Suspense fallback={<p>Carregando.</p>}>
        <PainelIndicadores />
      </Suspense>
    )
  }
  if (item.caminho === CAMINHO_RELATORIOS) {
    return (
      <Suspense fallback={<p>Carregando.</p>}>
        <Relatorios />
      </Suspense>
    )
  }
  if (item.caminho === CAMINHO_CONFIGURACOES) {
    return (
      <Suspense fallback={<p>Carregando.</p>}>
        <Configuracoes />
      </Suspense>
    )
  }
  if (item.caminho === CAMINHO_IGREJAS) {
    return (
      <Suspense fallback={<p>Carregando.</p>}>
        <Igrejas />
      </Suspense>
    )
  }
  if (item.caminho === CAMINHO_NUMEROS) {
    return (
      <Suspense fallback={<p>Carregando.</p>}>
        <Numeros />
      </Suspense>
    )
  }
  return <Pagina titulo={item.rotulo} />
}

/** O link do aviso abre "/?item=...&acao=..."; quem tem perfil de gestão chega em Minhas escalas com a mesma busca. */
function ParaMinhasEscalas() {
  const { search } = useLocation()
  return <Navigate to={{ pathname: CAMINHO_MINHAS_ESCALAS, search }} replace />
}

export function Rotas({ menu }: { menu: ItemMenu[] }) {
  const caminhos = new Set(menu.map((i) => i.caminho))
  const pessoal = caminhos.has(CAMINHO_MINHAS_ESCALAS)
  const itemNaBusca = new URLSearchParams(useLocation().search).has('item')
  return (
    <Routes>
      {pessoal && !caminhos.has('/') && itemNaBusca && <Route path="/" element={<ParaMinhasEscalas />} />}
      {menu.map((item) => (
        <Route key={item.caminho} path={item.caminho === CAMINHO_CONFIGURACOES ? `${item.caminho}/*` : item.caminho} element={elemento(item)} />
      ))}
      {pessoal && <Route path="/historico" element={<Historico />} />}
      {pessoal && <Route path="/perfil" element={<Perfil />} />}
      {(pessoal || caminhos.has('/perfil')) && <Route path="/instalar" element={<Instalar />} />}
      {caminhos.has(CAMINHO_RELATORIOS) && <Route path="/relatorio" element={<Navigate to={CAMINHO_RELATORIOS} replace />} />}
      <Route path="*" element={<Navigate to={menu[0].caminho} replace />} />
    </Routes>
  )
}
