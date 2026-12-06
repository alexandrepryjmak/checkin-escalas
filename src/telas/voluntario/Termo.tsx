import { VERSAO_TERMO } from '../../shared/termo'

/** Texto do termo. Rascunho: o conteúdo final depende de validação jurídica. */
export function TextoTermo() {
  return (
    <div className="termo-texto">
      <p className="aviso-juridico">Texto em validação jurídica</p>
      <h3>O que é coletado</h3>
      <p>
        A localização do seu celular, lida uma vez a cada toque em Cheguei, e só no período em que a igreja aceita a
        confirmação de chegada da sua escala. Ela serve apenas para confirmar que você está no local. Quando você toca
        em Estou saindo, a localização não é lida. O aplicativo não acompanha você em nenhum outro momento.
      </p>
      <h3>O que fica guardado</h3>
      <p>
        As coordenadas do seu celular não são guardadas. Fica guardado se você chegou, o horário e, quando você
        tocou em Cheguei antes de estar no local, uma distância aproximada até ele.
      </p>
      <h3>Quem pode ver</h3>
      <p>
        Se você chegou e o horário são vistos pelos administradores da igreja, pelo líder do ministério em que você
        está escalado e pelas pessoas a quem a igreja deu o perfil Consulta, que só lê. A distância aproximada, de
        quando você tocou antes de chegar ao local, é vista só pelo administrador e pelo líder do seu ministério. A
        igreja pode desligar essa visualização nas regras dela.
      </p>
      <h3>Por quanto tempo</h3>
      <p>Pelo prazo definido pela igreja. Se a igreja não definir outro, 12 meses. Depois disso, os registros são apagados.</p>
      <h3>Se você não aceitar</h3>
      <p>Nada acontece com você: recusar não gera punição de nenhum tipo. Sem o aceite, você só não consegue avisar sua chegada pelo aplicativo.</p>
      <h3>Como revogar</h3>
      <p>
        A qualquer momento, na tela Perfil, no botão Revogar consentimento. O que já foi registrado dentro do prazo
        de guarda continua guardado até o fim desse prazo.
      </p>
      <p className="versao-termo">Versão do termo: {VERSAO_TERMO}</p>
    </div>
  )
}

type Props = { ocupado: boolean; erro: string | null; onAceitar: () => void }

export function Termo({ ocupado, erro, onAceitar }: Props) {
  return (
    <section className="cartao" aria-labelledby="titulo-termo">
      <h2 id="titulo-termo">Termo de consentimento</h2>
      <TextoTermo />
      {erro && <p role="alert" className="erro">{erro}</p>}
      <button type="button" className="botao botao-primario" disabled={ocupado} onClick={onAceitar}>
        Aceitar o termo
      </button>
    </section>
  )
}
