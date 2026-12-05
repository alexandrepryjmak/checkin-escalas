import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { CAMINHO_CONFIGURACOES, CAMINHO_ESCALAS, CAMINHO_MINHAS_ESCALAS, type ItemMenu } from './menus'
import { Pagina } from './componentes/Pagina'
import { Inicio } from './voluntario/Inicio'
import { Perfil } from './voluntario/Perfil'

// a área do administrador (mapa, planilhas) é pesada: só baixa quando o admin abre Configurações
const Escalas = lazy(() => import('./gestao/Escalas').then((m) => ({ default: m.Escalas })))
const Configuracoes = lazy(() => import('./config/Configuracoes').then((m) => ({ default: m.Configuracoes })))

function elemento(item: ItemMenu) {
  if (item.caminho === '/' || item.caminho === CAMINHO_MINHAS_ESCALAS) return <Inicio />
  if (item.caminho === '/perfil') return <Perfil />
  if (item.caminho === CAMINHO_ESCALAS) {
    return (
      <Suspense fallback={<p>Carregando.</p>}>
        <Escalas />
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
  return <Pagina titulo={item.rotulo} />
}

export function Rotas({ menu }: { menu: ItemMenu[] }) {
  const caminhos = new Set(menu.map((i) => i.caminho))
  const pessoal = caminhos.has(CAMINHO_MINHAS_ESCALAS)
  return (
    <Routes>
      {menu.map((item) => (
        <Route key={item.caminho} path={item.caminho === CAMINHO_CONFIGURACOES ? `${item.caminho}/*` : item.caminho} element={elemento(item)} />
      ))}
      {pessoal && <Route path="/historico" element={<Pagina titulo="Histórico" />} />}
      {pessoal && <Route path="/perfil" element={<Perfil />} />}
      <Route path="*" element={<Navigate to={menu[0].caminho} replace />} />
    </Routes>
  )
}
