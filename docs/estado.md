# Check-in de Escalas: estado em 06/12/2026

Documento para as notas do projeto. Resume o que está pronto, como foi medido, onde está o código, o que mudou em relação ao plano e o que falta.

## O que está pronto

Todas as funções estão construídas e revisadas, de 1 a 11, e a mudança de direção de 06/12/2026 (tarefa 13, abaixo da lista) está aplicada. A 12 (publicação e piloto) tem a documentação escrita e depende de contas do Alexandre para o resto.

1. Fundação do projeto: Vite, React, TypeScript, testes, PWA e demonstração com dados inventados.
2. Banco de dados e segurança por linha: esquema `checkin`, perfis, isolamento por igreja e testes do banco.
3. Regras de domínio: janela de chegada, distância, raio, tolerância e situações de chegada e saída.
4. Login Google, vínculo por e-mail, perfis e termo de consentimento.
5. Configurações do administrador: locais, ministérios, pessoas com importação, regras, guarda e registro.
6. Escalas: eventos, itens, repetição semanal, fuso da igreja e proteção da escala iniciada.
7. Chegada (Cheguei) e saída (Estou saindo) do voluntário, com gravação atômica e função Netlify.
8. Avisos no celular: relógio no banco, envio por Web Push, instalação e ativação no app.
9. Quem já chegou e Participação, com tempo real, distância aproximada para quem pode ver e exportação em Excel.
10. Dono da plataforma: criar e ativar igrejas, convidar administrador e números gerais.
11. Guarda de dados: limpeza diária dentro do banco, com o prazo de cada igreja.

Tarefa 13, mudança de direção de 06/12/2026 ("menos cara de controle, mais cara de confirmar que o voluntário chegou"): vocabulário de chegada em todas as telas, avisos e documentos; nenhuma coordenada guardada (migração `0012_chegada.sql`); o líder vê só a distância aproximada de quem ainda não chegou, sem mapa; Participação só com números por pessoa, sem percentual; a diferença entre chegar no horário e depois do início continua.

## Testes medidos em 06/12/2026

Rodados nesta data, na branch `construcao-v1`, depois da mudança de direção (tarefa 13) e da onda de correções da revisão geral.

| Conjunto | Resultado |
| --- | --- |
| `npm test` (Vitest) | 294 testes passando, em 29 arquivos |
| `npm run test:db` (pgTAP em Postgres 16 descartável) | 562 asserções passando, em 11 arquivos |
| `npx playwright test` (Chromium, modo demonstração) | 65 passando |

## Endereços

- Repositório no GitHub: `alexandrepryjmak/checkin-escalas`.
- A branch `main` guarda as tarefas 1 a 9. O pull request 2 guarda o restante. Essa divisão foi informada no pedido e não pôde ser conferida no repositório local, que não tem as branches remotas.
- Projeto Supabase: `timer-pro-ao-vivo` (compartilhado com outros apps).

## Decisões tomadas na construção que diferem do plano

Cada uma foi conferida no código.

- As tabelas ficam no esquema `checkin` do projeto Supabase compartilhado.
- As planilhas usam exceljs, não SheetJS.
- O relógio dos avisos e a limpeza diária rodam dentro do banco (`pg_cron`), não como funções agendadas da Netlify. A Netlify só roda a função de avisos quando há aviso a enviar.
- Quem tem perfil de gestão também pode ser escalado: o item Minhas escalas aparece no menu de administrador, líder e consulta.
- O termo de consentimento é exigido só para avisar a chegada. Estou saindo funciona depois da revogação.
- O app não oferece saída por detecção de saída do raio, porque exigiria uma segunda leitura de localização.
- Pessoas nunca são apagadas pelo app, só desativadas. A igreja não pode ficar sem administrador ativo.
- Uma escala que já começou (botão Cheguei já disponível ou chegada registrada) não pode ser alterada nem apagada pelo app. Um evento com histórico não pode ser apagado.
- Igreja inativa não dá acesso a ninguém.
- O líder vê só os ministérios que lidera, em Quem já chegou e em Participação.
- Desde 06/12/2026 nenhuma coordenada é guardada: a função calcula a distância e descarta a leitura; só de quem tocou antes de chegar fica a distância, arredondada aos 100 metros. De quem chegou, nenhuma distância. O OpenStreetMap só é usado na tela Locais, do administrador, e não recebe dado de voluntário.
- Quem estava a caminho e não tocou de novo até a janela fechar aparece como sem confirmação, nas duas telas.
- Sair do app desliga os avisos naquele celular.
- O dono da plataforma não pode ser membro de nenhuma igreja. Todo administrador que ele acrescenta fica registrado no Registro da igreja.
- A limpeza diária também apaga o registro de ações antigo e os eventos antigos que ficaram sem escala.

Consequência prática da penúltima decisão: o Alexandre precisa de duas contas Google, uma para o dono da plataforma e outra para ser administrador da Transforme.

## Pendências

### Do Alexandre

1. Aplicar as 12 migrações no projeto `timer-pro-ao-vivo`, expor o esquema `checkin`, conferir as extensões e as duas rotinas, e conferir o dono das tabelas (guia `docs/publicacao.md`, passos 1 a 5).
2. Ligar o login Google (o cadastro por e-mail e senha de outros apps do projeto pode continuar, o app aceita só identidade Google) e cadastrar o e-mail do dono da plataforma (passos 6 e 7). Conferir antes se outro app do projeto depende do login por e-mail.
3. Gerar as chaves VAPID, criar o site na Netlify com as variáveis e preencher o relógio dos avisos (passos 8 a 10).
4. Criar a igreja Transforme e entrar como administrador (passo 11).
5. Abrir o pull request com as imagens de `docs/prints` e executar o roteiro `docs/roteiro-piloto.md` em um Android e em um iPhone.
6. Fazer a lista "Conferir no ambiente real" (passo 12 do guia) e levar os resultados ao Claude.
7. Decidir quem revisa o texto do termo e a política de privacidade, antes da entrada da segunda igreja. Escrever na política que quem administra o projeto Supabase tem acesso técnico ao banco (situações, horários e distâncias; não há coordenadas).
8. Decidir o nome definitivo do produto e a identidade visual.

### Do Claude

1. Registrar o resultado do piloto e as pendências em `claude/checkin-escalas-estado.md`, no projeto, a partir do que o Alexandre trouxer.
2. Rever o texto do termo com o Jurídico. Mudar o texto exige nova versão do termo.
3. Corrigir o que o piloto mostrar e medir a duração da função `enviar-avisos` e o consumo de créditos.
4. Itens menores adiados nas revisões, sem risco para o piloto: filtrar também por igreja nas alterações e exclusões do cliente (hoje só a segurança por linha cerca), aviso na tela quando o administrador troca o próprio e-mail e perde o vínculo, sem paginação no máximo de 2000 itens de escala por consulta.
5. Antes de entrar a segunda igreja: revisar o termo e a política de privacidade já validados, e conferir de novo o plano gratuito do Supabase e da Netlify.

## Pendências conhecidas

Achados da revisão geral de 06/12/2026 que ficaram para depois do piloto, com o motivo.

- A rotina do banco só vira `aguardando` em sem confirmação; quem ficou a caminho continua `fora_do_local` no banco depois da janela. As três telas já mostram "sem confirmação"; só uma leitura direta no SQL vê o valor antigo.
- `checkin.email_google()` não confere `email_verified` da identidade Google. O Google só entrega contas com e-mail verificado, então o risco é teórico; a correção é uma linha.
- O link do aviso no celular não leva a igreja. Quem tem vínculo em duas igrejas e está com a outra ativa abre o app sem a escala em destaque. Não acontece com uma igreja só.
- A limpeza diária não apaga nome e e-mail de pessoas desativadas, aceites do termo nem inscrições de aviso. Não contradiz o termo, que fala de registros, mas a política de privacidade precisa dizer isso.
- `travar_presenca` confere `auth.role()` além de `current_user`: redundância sem efeito.
- O teste antigo de `coordenadas_visiveis` deixou de existir com a função; nada a fazer além de lembrar.
- A alteração de item pelo líder é testada só para a troca de ministério; a política também cobre pessoa e local, e o teste extra pode vir depois.
- Dados de teste repetidos entre os arquivos pgTAP e o auxiliar `h()` repetido nos testes: só manutenção.
- Aceites e inscrições do próprio usuário continuam legíveis por ele em igreja desativada: são linhas dele mesmo.
- Fronteira exata de `dentroDoRaio`, raio padrão não inteiro e o campo `fim` sem uso na avaliação: sem efeito no piloto (um raio não inteiro só gera erro genérico ao salvar).
- O menu pisca por um instante ao trocar de perfil: cosmético.
- Índice com `lower(trim)`, Sair na demonstração, seletor de igreja e `localStorage`: sem risco com uma igreja.
- Alterações e exclusões do cliente filtram só pelo id; a segurança por linha é a cerca e está correta. Defesa extra pode esperar.
- O administrador que troca o próprio e-mail perde o vínculo; o dono recupera com Adicionar administrador. Um aviso na tela pode vir depois.
- Limites do raio repetidos em dois lugares e tamanho máximo do arquivo de importação: cosmético.
- Escalas lidas com limite de 2000 itens, sem paginação: uma igreja não chega perto.
- `instanteNoFuso` no salto de horário de verão: o Brasil não tem horário de verão hoje.
- Falta pgTAP para mover evento e ministério de item já iniciado: o gatilho cobre.
- Falha ao gravar o registro de ação vira só um aviso na tela: aceito.
- A demonstração importa `registrarCheckin` de `src/servidor`: só no adaptador de demonstração, sem segredo.
- Teste paralelo em memória, leitura do aceite pela segurança por linha: podem esperar.
- Avisos enviados um a um em lotes de 100, `renovarInscricao`, item pulado numa corrida rara, saída lenta do app: volume do piloto é pequeno.
- `window.__demo` e `?demo=1` existem em produção: só dados fictícios; avisar os testadores para não usar links com `?demo=1`.
- Ids unidos por vírgula nas consultas e a referência de `ministerioIds`: sem efeito observável.
- `fusoValido` aceita apelidos de fuso: o banco valida de novo.
- O corte da limpeza é calculado em UTC e o evento antigo sem escala é apagado: decisões de produto.
- Os blocos de `pg_cron`, `pg_net` e da publicação Realtime nunca rodam nos testes locais; foram conferidos à mão e o guia de publicação tem a conferência no projeto real.
- Todo o Playwright roda no adaptador de demonstração; o adaptador real só tem testes com cliente simulado. O piloto confere o resto.
