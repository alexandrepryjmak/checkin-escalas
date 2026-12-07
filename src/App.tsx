import { BrowserRouter, NavLink } from 'react-router-dom'
import { ProvedorDados } from './cliente/dados'
import { MODO_DEMO, NOME_APP, PERFIS, type PerfilId } from './cliente/demo'
import { ProvedorSessao, usarSessao } from './cliente/sessao'
import { Entrar } from './telas/Entrar'
import { menuDaSessao } from './telas/menus'
import { Rotas } from './telas/Rotas'
import { SemAcesso } from './telas/SemAcesso'

function Cabecalho() {
  const { perfilDemo, trocarPerfilDemo, vinculos, vinculoAtivo, trocarIgreja, usuario, sair } = usarSessao()
  return (
    <header className="cabecalho">
      <div className="cabecalho-dentro">
      <div className="cabecalho-topo">
        <h1>{NOME_APP}</h1>
        {MODO_DEMO && <span className="selo-demo">Demonstração</span>}
      </div>
      {MODO_DEMO && perfilDemo && (
        <label className="campo">
          Perfil de demonstração
          <select value={perfilDemo} onChange={(e) => trocarPerfilDemo(e.target.value as PerfilId)}>
            {PERFIS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.rotulo}
              </option>
            ))}
          </select>
        </label>
      )}
      {MODO_DEMO && perfilDemo && (
        <p className="ajuda cabecalho-linha">Perfil atual: {PERFIS.find((p) => p.id === perfilDemo)?.rotulo}</p>
      )}
      {vinculos.length > 1 && vinculoAtivo && (
        <label className="campo">
          Igreja
          <select value={vinculoAtivo.igrejaId} onChange={(e) => trocarIgreja(e.target.value)}>
            {vinculos.map((v) => (
              <option key={v.igrejaId} value={v.igrejaId}>
                {v.igrejaNome}
              </option>
            ))}
          </select>
        </label>
      )}
      {!MODO_DEMO && usuario && (
        <button type="button" className="botao botao-discreto" onClick={() => void sair()}>
          Sair
        </button>
      )}
      </div>
    </header>
  )
}

function Conteudo() {
  const { carregando, erro, usuario, vinculos, vinculoAtivo, dono } = usarSessao()

  if (carregando) return <main className="area"><p>Carregando.</p></main>
  if (!usuario) return <Entrar />
  if (erro) return <main className="area"><p role="alert" className="erro">Não foi possível carregar a sua sessão: {erro}</p></main>
  if (vinculos.length === 0 && !dono) return <main className="area"><SemAcesso /></main>

  const menu = menuDaSessao(vinculoAtivo?.perfil ?? null, dono)
  return (
    <>
      <nav aria-label="Menu principal" className="menu">
        {menu.map((item) => (
          <NavLink key={item.caminho} to={item.caminho} end={item.caminho === '/'}>
            {item.rotulo}
          </NavLink>
        ))}
      </nav>
      <main className="area">
        <Rotas menu={menu} />
      </main>
    </>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <ProvedorDados>
        <ProvedorSessao>
          <Cabecalho />
          <Conteudo />
          <footer className="rodape">
            <p className="rodape-frase">Confirmação de chegada dos voluntários nas escalas.</p>
            <p className="sobretitulo">{NOME_APP}</p>
          </footer>
        </ProvedorSessao>
      </ProvedorDados>
    </BrowserRouter>
  )
}
