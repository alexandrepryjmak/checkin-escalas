import { useState } from 'react'
import { MODO_DEMO, NOME_APP, PERFIS, type PerfilId } from './cliente/demo'

export function App() {
  const [perfil, setPerfil] = useState<PerfilId>('admin')
  const rotuloPerfil = PERFIS.find((p) => p.id === perfil)?.rotulo

  return (
    <>
      <header>
        <h1>{NOME_APP}</h1>
        {MODO_DEMO && <span className="selo-demo">Demonstração</span>}
        {MODO_DEMO && (
          <label>
            Perfil de demonstração
            <select value={perfil} onChange={(e) => setPerfil(e.target.value as PerfilId)}>
              {PERFIS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.rotulo}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>
      <main>{MODO_DEMO && <p>Perfil atual: {rotuloPerfil}</p>}</main>
    </>
  )
}
