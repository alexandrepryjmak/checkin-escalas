import { Navigate, Route, Routes } from 'react-router-dom'
import type { ItemMenu } from './menus'
import { Pagina } from './componentes/Pagina'
import { Inicio } from './voluntario/Inicio'
import { Perfil } from './voluntario/Perfil'

function elemento(item: ItemMenu) {
  if (item.caminho === '/') return <Inicio />
  if (item.caminho === '/perfil') return <Perfil />
  return <Pagina titulo={item.rotulo} />
}

export function Rotas({ menu }: { menu: ItemMenu[] }) {
  return (
    <Routes>
      {menu.map((item) => (
        <Route key={item.caminho} path={item.caminho} element={elemento(item)} />
      ))}
      <Route path="*" element={<Navigate to={menu[0].caminho} replace />} />
    </Routes>
  )
}
