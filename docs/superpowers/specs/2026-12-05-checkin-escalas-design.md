# Check-in de Escalas: especificação da primeira versão

Escrita em 05/12/2026. Situação: aguardando aprovação do Alexandre. Nada foi construído.
"Check-in de Escalas" é nome provisório. O nome definitivo está na lista de decisões em aberto.

## 1. Intenção

Dar às igrejas uma forma simples de saber se o voluntário escalado chegou ao local no horário, sem chamada manual e sem planilha. O líder abre o painel e vê quem chegou, quem atrasou, quem está em outro lugar e quem não respondeu.

O produto nasce para várias igrejas e é gratuito. A Transforme é o piloto. As demais entram por convite do Alexandre.

## 2. Metas, o que fica de fora e o que seria fracasso

Metas da primeira versão:
- Presença dos voluntários nas escalas, por local e horário.
- Check-in confirmado pela localização do celular no instante do toque.
- Registro do local exato de quem toca no aviso fora do raio do local.
- Mais de um check-in e check-out no mesmo dia, em locais diferentes.
- Painel de administração por igreja, com as regras configuráveis.
- Cadastro de pessoas e painéis por perfil no mesmo formato do app de orçamento.

Fica de fora da primeira versão:
- Rastreamento contínuo ou em segundo plano. O app web não faz isso.
- Check-out automático ao sair do raio com o app fechado.
- App nas lojas da Apple e do Google.
- Cadastro público de igrejas.
- Acompanhamento de equipes em campo e alertas de segurança.
- Cobrança, planos pagos e integração com outros sistemas de escala.

Seria fracasso, mesmo funcionando:
- Uma igreja enxergar dado de outra.
- Coletar localização fora do instante do toque ou fora do horário da escala.
- O voluntário não entender o que é coletado antes de aceitar.
- Depender de serviço pago para funcionar.

## 3. Limites conhecidos

- App web instalável (PWA). A localização só é lida com o app aberto, depois do toque do voluntário.
- No iPhone, o aviso só chega com o app instalado na tela inicial (iOS 16.4 ou superior). O primeiro acesso precisa ensinar essa instalação.
- O celular sempre pede permissão de localização e de notificação. O voluntário pode negar. O app bloqueia o check-in enquanto a localização estiver negada e explica como liberar.
- LGPD (Lei 13.709/2018): localização é dado pessoal. Base legal: consentimento do voluntário, com termo no primeiro acesso, finalidade declarada e opção de revogar. A recusa não pode gerar punição. Cada igreja é a controladora dos dados dos seus voluntários. O Alexandre, como dono da plataforma, é o operador.
- Custo zero: tudo precisa caber nos planos gratuitos do Supabase e do Netlify. Os limites atuais ainda não foram conferidos (ver decisões em aberto).

## 4. Formas de construir avaliadas

| Caminho | Como seria | Avaliação |
|---|---|---|
| A. Supabase com Netlify | Login Google pelo Supabase, banco com isolamento por igreja, rotina agendada para os avisos, telas em React | Escolhido pelo Alexandre em 05/12/2026 |
| B. Planilha Google e Netlify Functions | Mesma base do app de orçamento | Descartado: a planilha não isola dados por igreja, tem limite de leituras por minuto e juntaria a localização de várias igrejas em um arquivo |
| C. Firebase | Login Google e avisos nativos | Descartado: plataforma nova para administrar e banco menos prático para relatórios de presença |

Motivo da escolha: o isolamento por igreja fica no próprio banco, o Alexandre já usa Supabase e Netlify, e o fluxo de publicação por GitHub e pull request é o mesmo do orçamento.

## 5. Perfis

Decididos pelo Alexandre em 05/12/2026, espelhando o app de orçamento.

| Perfil | O que faz |
|---|---|
| Dono da plataforma | Cria igrejas, convida o administrador de cada uma e vê só números gerais de uso (igrejas, pessoas, escalas, check-ins). Não vê nomes de voluntários nem localização |
| Administrador da igreja | Gestão completa da própria igreja: locais, ministérios, pessoas, escalas, regras, guarda de dados e registro |
| Líder de ministério | Monta escalas e acompanha a presença apenas dos próprios ministérios |
| Consulta | Lê os painéis de presença da igreja. Não edita |
| Voluntário | Vê as próprias escalas, recebe avisos e faz check-in e check-out |

Uma pessoa pode ter um perfil de gestão e também ser escalada como voluntária.

## 6. Cadastro de pessoas e login

Decisão do Alexandre: mesmo formato do app de orçamento.

- Login só com conta Google.
- A pessoa entra se o e-mail Google dela estiver cadastrado na tela Pessoas de alguma igreja.
- Cadastro em Configurações, tela Pessoas: nome, e-mail Google, perfil e ministérios em que atua. Pessoa pode ser desativada sem apagar o histórico.
- Nomes de ministérios e de pessoas são editáveis no app.
- Permissões conferidas no servidor a cada ação.
- No primeiro acesso, o voluntário lê e aceita o termo de consentimento. Sem aceite, não há check-in. O aceite fica registrado com data e versão do termo.
- O voluntário pode revogar o consentimento na própria tela de perfil. A revogação encerra a coleta e mantém o histórico até o fim do prazo de guarda.

Proposta do Claude, a confirmar: importação de várias pessoas de uma vez por planilha (nome, e-mail, ministério), para a carga inicial da igreja.

## 7. Como funciona

Entrada de uma igreja:
1. O dono da plataforma cria a igreja (nome, cidade, fuso horário) e informa o e-mail Google do administrador.
2. O administrador entra, cadastra locais, ministérios e pessoas, e revisa as regras.

Locais:
- Nome, endereço, ponto no mapa e raio em metros. Raio padrão: 100 metros.

Escalas:
- Cada item da escala liga uma pessoa a um local, com data, hora de início e hora de fim, dentro de um evento (por exemplo, "Culto de domingo, 19h").
- Opção de repetir toda semana.
- A mesma pessoa pode ter vários itens no mesmo dia, em locais diferentes.

No horário:
1. O aviso chega ao celular antes do início, conforme a antecedência configurada.
2. O voluntário toca no aviso. O app abre e lê a localização uma vez.
3. Dentro do raio: check-in registrado. Depois da tolerância de atraso, fica como atrasado.
4. Fora do raio: o app registra o local exato daquele instante e marca "fora do local". O voluntário pode tentar de novo ao chegar, enquanto a janela estiver aberta.
5. Sem toque até o fim da janela: "sem resposta".
6. Sem aviso (notificação negada ou não entregue): o voluntário abre o app e toca em "Fazer check-in" dentro da janela. O resultado é o mesmo.

Check-out:
1. No horário de fim chega o aviso de check-out. O toque confirma a saída.
2. O voluntário pode encerrar antes pelo botão "Encerrar".
3. Sem toque: "check-out não confirmado".
4. Com o app aberto, se a leitura mostrar o voluntário fora do raio, o app oferece o check-out. Não há detecção com o app fechado.

Situações de cada item da escala:
- Entrada: aguardando, presente, atrasado, fora do local, sem resposta.
- Saída: aguardando, confirmada, encerrada antes, não confirmada.

## 8. Regras configuráveis por igreja

Decisão do Alexandre: tudo em um painel de administração da igreja. Os valores abaixo são o padrão inicial proposto pelo Claude.

| Regra | Padrão |
|---|---|
| Antecedência do aviso de check-in | 10 minutos antes do início |
| Abertura da janela de check-in | 30 minutos antes do início |
| Tolerância de atraso | 15 minutos depois do início |
| Fechamento da janela de check-in | 60 minutos depois do início |
| Aviso de check-out | No horário de fim |
| Raio padrão dos locais | 100 metros |
| Tempo de guarda dos registros | 12 meses |
| Quem vê o local exato de quem está fora do local | Administrador e líder do ministério |

Não configurável: a localização só é coletada no instante do toque do voluntário. É limite do app web e é o que o termo de consentimento promete.

## 9. Telas por perfil

Voluntário (celular):
- Início: próximas escalas, com botão de check-in quando a janela está aberta.
- Histórico das próprias presenças.
- Perfil: permissões do celular, termo de consentimento, revogação.

Líder de ministério:
- Painel do evento: lista dos escalados do ministério, com a situação de cada um, atualizada na hora. Quem está fora do local aparece com mapa.
- Escalas dos próprios ministérios.
- Relatório de presença por período e por pessoa.

Consulta:
- Os mesmos painéis e relatórios, para a igreja toda, sem edição e sem o local exato.

Administrador da igreja:
- Tudo do líder, para a igreja toda.
- Configurações: Locais, Ministérios, Pessoas, Escalas, Regras de check-in, Guarda de dados e Registro.

Dono da plataforma:
- Igrejas: criar, convidar administrador, desativar.
- Números gerais de uso.

Esboço do painel do evento:

```
Culto de domingo · 19h · Campus Nereu
Presentes 14   Atrasados 2   Fora do local 1   Sem resposta 3

Recepção
  Ana Souza        presente      18h41
  Bruno Lima       atrasado      19h22
  Carla Dias       fora do local 18h55  [ver no mapa]
  Diego Reis       sem resposta
```

Nomes do esboço são inventados.

## 10. Dados

Tabelas previstas: igrejas, pessoas, vínculos de pessoa com igreja e perfil, ministérios, locais, eventos, itens de escala, registros de check-in e check-out, inscrições de aviso do celular, aceites do termo, regras da igreja e registro de ações.

Decisões do Claude sobre os dados:
- Check-in dentro do raio guarda só o resultado, a hora e a distância aproximada até o local. As coordenadas exatas são guardadas apenas quando o voluntário está fora do raio. Motivo: coletar o mínimo necessário.
- Uma rotina diária apaga os registros mais antigos que o prazo de guarda da igreja.
- Toda linha pertence a uma igreja. As regras de acesso ficam no banco (segurança por linha).

## 11. Segurança e privacidade

- Isolamento por igreja feito no banco e testado de forma automática para cada perfil.
- O dono da plataforma não tem acesso de leitura a pessoas, escalas individuais e localização. Vê só contagens.
- Sem dados reais no código, nos testes ou na demonstração.
- Chaves de serviço só nas variáveis de ambiente do Netlify e do Supabase.
- Registro de ações de gestão: quem cadastrou, alterou ou apagou.
- Termo de consentimento e política de privacidade publicados no app. O texto precisa de validação jurídica antes da entrada da segunda igreja.

## 12. Tecnologia

- Telas: Vite, React 18 e TypeScript, como no app de orçamento. PWA com service worker para instalação e avisos.
- Login: Supabase Auth com provedor Google.
- Banco: Supabase (PostgreSQL) com segurança por linha.
- Avisos: padrão Web Push, com chaves VAPID. Rotina agendada a cada minuto que busca os itens de escala cujo aviso venceu e envia.
- Mapa: Leaflet com OpenStreetMap.
- Hospedagem: Netlify. Código no GitHub, publicação por pull request.
- Testes: Vitest para regras e permissões. Playwright em modo demonstração para as telas.

## 13. O que fica a critério de quem constrói

- Estrutura exata das tabelas e nomes de colunas.
- Como tratar leitura de localização imprecisa (por exemplo, precisão pior que o raio).
- Onde roda a rotina agendada: no Supabase ou no Netlify.
- Desenho visual das telas. Identidade neutra, com cores trocáveis por igreja.
- Ordem das entregas, desde que a primeira permita o piloto na Transforme.

## 14. Decisões em aberto, do Alexandre

1. Nome do produto.
2. Projeto no Supabase. A conta já tem dois projetos ativos (reserva-espacos-ib-transforme e timer-pro-ao-vivo). Pelo que o Claude conhecia, o plano gratuito limita a dois projetos ativos por organização. Falta conferir o limite atual e escolher entre nova organização gratuita, reaproveitar um projeto existente ou pausar um deles.
3. Projeto no Google Cloud para o login: novo ou o mesmo do orçamento.
4. Importação de pessoas por planilha na primeira versão.
5. Quem redige e valida o termo de consentimento e a política de privacidade.

## 15. Histórico das decisões

Todas de 05/12/2026, na conversa de especificação:
- App web com aviso no horário, no lugar de app nativo.
- Produto para várias igrejas, com foco em presença em escalas.
- Cada igreja vê só os próprios dados.
- Piloto na Transforme e entrada de novas igrejas por convite.
- Regras configuráveis no painel de administração da igreja.
- Cadastro por login Google, no formato do app de orçamento, com painel por perfil.
- Cinco perfis: Dono da plataforma, Administrador da igreja, Líder de ministério, Consulta e Voluntário.
- Construção com Supabase e Netlify.
