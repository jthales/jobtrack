# JobTrack

**Organize sua busca por emprego em um só lugar:** candidaturas, recrutadores, conversas, follow-ups, entrevistas e aprendizados com cada processo — sem planilhas, sem login e sem mandar seus dados para a internet.

[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-green.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-22%20%7C%2024-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![Angular](https://img.shields.io/badge/angular-22-dd0031?logo=angular&logoColor=white)](https://angular.dev)

> 🔒 **Seus dados ficam no seu computador**, num arquivo local (banco de dados JSON) ou no próprio navegador. Nada é enviado para servidores de terceiros e nenhuma mensagem é enviada automaticamente: o JobTrack prepara o texto, você decide se envia.

---

## Sumário

- [Por que usar](#por-que-usar)
- [Funcionalidades](#funcionalidades)
- [Começando em 5 minutos](#começando-em-5-minutos)
- [Guia de uso](#guia-de-uso)
- [Seus dados: onde ficam, backup e vários navegadores](#seus-dados-onde-ficam-backup-e-vários-navegadores)
- [Publicar online para outras pessoas usarem](#publicar-online-para-outras-pessoas-usarem)
- [Solução de problemas](#solução-de-problemas)
- [Para desenvolvedores](#para-desenvolvedores)
- [Contribuindo](#contribuindo)
- [Licença](#licença)

---

## Por que usar

Quem procura emprego se candidata a dezenas de vagas, fala com vários recrutadores e precisa lembrar de quando cobrar um retorno. Planilhas ficam bagunçadas rápido e os follow-ups se perdem. O JobTrack junta tudo e mostra **o que fazer hoje**:

- quais follow-ups vencem hoje ou estão atrasados;
- quais candidaturas ainda não têm nenhum contato, com um botão que já abre a busca de **Talent Acquisition e recrutadores da empresa no LinkedIn**;
- quais processos estão parados há muitos dias;
- por que você não seguiu nos processos encerrados e o que melhorar (com um relatório pronto para colar em uma IA).

## Funcionalidades

| Área                        | O que você faz                                                                                                                                                                                                                                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dashboard**               | Indicadores (candidaturas, em andamento, entrevistas, propostas, recusas, follow-ups pendentes e atrasados), gráficos por status, plataforma e semana, funil de conversão, tempo médio até a resposta, taxa de resposta, ranking de plataformas e de recrutadores mais responsivos e **ações prioritárias**.                                |
| **Candidaturas**            | Cadastro completo (vaga, local, contrato, faixa salarial, stack, plataforma, prioridade, contatos), tabela com busca, filtros e ordenação, filtros rápidos (internacionais, remotas, alta prioridade, com follow-up pendente, **sem contato**), duplicar, arquivar, excluir com desfazer e exportar para CSV.                               |
| **Pipeline (Kanban)**       | 12 etapas, arrastar e soltar (mouse e toque), dias parados, próximo follow-up e histórico automático de cada mudança.                                                                                                                                                                                                                       |
| **Detalhe da candidatura**  | Linha do tempo automática, anotações de entrevista, contatos com o status de cada abordagem, follow-ups, motivo da recusa e botão para pedir feedback.                                                                                                                                                                                      |
| **Recrutadores e contatos** | LinkedIn, e-mail e WhatsApp com atalhos, um mesmo contato ligado a várias vagas e o status da abordagem em cada vaga: _A contatar → Contato solicitado → Aceitou o convite → Mensagem enviada → Currículo enviado → Feedback solicitado → Respondeu_.                                                                                       |
| **Follow-ups**              | Sugestões em 3, 7 e 14 dias (configuráveis), estados _Pendente / Vence hoje / Atrasado / Concluído_, **Marcar como realizado** (registra a interação e agenda o próximo), adiar e avisos dentro do app.                                                                                                                                     |
| **Modelos de mensagem**     | 16 modelos (8 situações, em português e inglês) que usam os dados da vaga e do seu perfil, inclusive **só as tecnologias da vaga que você domina**. O app **sugere o modelo certo para o momento** do processo e da conversa. Contador com o limite de 300 caracteres do convite do LinkedIn, botões "copiar" e "copiar e registrar envio". |
| **Recusas e aprendizados**  | Motivos da recusa, feedback da empresa, sua análise, em que etapa os processos param e um **relatório em Markdown para colar em uma IA** e montar um plano de melhoria (sem nomes de recrutadores; nomes de empresas opcionais).                                                                                                            |
| **Meu perfil**              | Apresentação curta, trajetória, resultados de destaque e principais tecnologias, em português e inglês. É o que alimenta os modelos de mensagem.                                                                                                                                                                                            |
| **Dados**                   | Banco de dados JSON local compartilhado entre navegadores (com atualização ao vivo) ou armazenamento do navegador; backup e restauração em JSON, CSV para Excel, dados de exemplo e modo temporário.                                                                                                                                        |
| **Interface**               | Tema claro e escuro, funciona em computador, tablet e celular, busca global (`Ctrl+K` ou `/`), atalhos de teclado e acessibilidade.                                                                                                                                                                                                         |

---

## Começando em 5 minutos

### 1. Instale o Node.js

O JobTrack precisa do **Node.js 22 ou 24** (versões LTS).

- **Windows e macOS:** baixe o instalador "LTS" em [nodejs.org](https://nodejs.org) e siga os passos.
- **Linux:** use o gerenciador de pacotes da sua distribuição ou o [nvm](https://github.com/nvm-sh/nvm) (`nvm install 24`).

Para conferir, abra um terminal (no Windows, o _Prompt de Comando_ ou o _PowerShell_) e rode:

```bash
node --version   # deve mostrar v22.x ou v24.x
```

### 2. Baixe o projeto

- **Sem Git:** na página do repositório, clique em **Code → Download ZIP** e extraia a pasta.
- **Com Git:** copie a URL em **Code** e rode `git clone <url-do-repositório>`.

### 3. Instale e abra

No terminal, dentro da pasta do projeto:

```bash
npm install      # só na primeira vez: baixa as dependências
npm run app      # compila e abre o JobTrack com o banco de dados JSON
```

Quando aparecer `Abra http://localhost:4300 em qualquer navegador deste computador`, acesse **http://localhost:4300**.

> Para fechar o JobTrack, volte ao terminal e aperte `Ctrl+C`. Seus dados continuam salvos. Para abrir de novo, rode `npm run app`.

### 4. Primeiro acesso

- **Quer conhecer antes?** Clique em **Explorar com dados de exemplo**. Quando quiser começar de verdade, apague os exemplos em **Dados e configurações → Zona de perigo → Apagar tudo**.
- **Pronto para usar?** Comece por **Meu perfil** (veja o guia abaixo) e depois cadastre sua primeira candidatura (tecla `N`).

---

## Guia de uso

### 1. Preencha seu perfil (5 minutos que valem a pena)

Em **Meu perfil**, escreva em português e inglês:

- **apresentação curta**: uma ou duas frases (cabe no convite do LinkedIn);
- **resumo da trajetória** e **resultados de destaque** (um por linha, com números quando possível);
- **principais tecnologias** e o link do seu **portfólio**.

Os modelos de mensagem usam esses textos e citam **só as tecnologias que coincidem com a stack da vaga**, ignorando versões e grafias diferentes (como _Node.js_ e _NodeJS_). A prévia ao lado mostra como o recrutador vai ler.

> Não coloque telefone, e-mail ou documentos no perfil.

### 2. Cadastre uma candidatura

Clique em **Nova candidatura** (ou aperte `N`). O formulário é dividido em seções:

1. **Vaga**: empresa, cargo, link, descrição, stack (separada por vírgulas) e senioridade.
2. **Local e contrato**: país, cidade, modelo (remoto, híbrido ou presencial), tipo de contrato e faixa salarial.
3. **Candidatura**: data, plataforma (LinkedIn, Indeed, site da empresa, indicação...), status e prioridade.
4. **Contatos**: quem está recrutando para a vaga (um contato novo ou já cadastrado) e em que pé está a abordagem.
5. **Acompanhamento**: próximo follow-up, versão do currículo enviada e observações.

A mesma empresa pode ter várias candidaturas; ela é reaproveitada pelo nome.

### 3. Encontre quem está recrutando

Ter um contato aumenta muito a chance de resposta. Candidaturas **em andamento e sem nenhum contato** aparecem:

- no **sino de notificações** e num aviso ao abrir o app;
- em **Ações prioritárias**, no Dashboard;
- destacadas na tabela, no Kanban e na página da vaga;
- no filtro rápido **Sem contato**.

O botão **Buscar no LinkedIn** abre a busca de pessoas com `"Nome da Empresa" AND ("talent acquisition" OR recruiter OR recrutador OR recrutadora OR "people partner")`. Achou alguém? Use **Vincular contato** para cadastrar a pessoa e ligá-la à vaga.

### 4. Acompanhe o processo no Pipeline

O ciclo padrão é **Candidatura enviada → Seleção → Entrevista com RH → Entrevista técnica → Entrevista com gestor → Proposta recebida → Contratado**. Também existem as etapas _Vaga salva_, _Contato com recrutador_, _Avaliação técnica_, _Reprovado_ e _Desistência_.

- Arraste os cards entre as colunas (no celular, toque e segure).
- Cada avanço entra na linha do tempo. **Voltar para uma etapa já visitada é tratado como correção**: o histórico e as estatísticas são ajustados.
- Os cards mostram há quantos dias o processo está parado e o próximo follow-up.

### 5. Registre conversas e faça follow-ups

Em cada contato ou candidatura, use **Registrar interação**: _Convite de conexão enviado, Convite aceito, Mensagem enviada, Currículo enviado, Feedback solicitado, Resposta recebida, Follow-up realizado, Entrevista agendada_ ou _Sem resposta_.

Ao registrar, o app sugere o próximo follow-up em 3, 7 ou 14 dias (ajuste os prazos em **Dados e configurações**). Na página **Follow-ups** você vê o que vence hoje e o que está atrasado, e marca como realizado; o próximo já é agendado.

### 6. Escreva mensagens com os modelos

Em **Modelos de mensagem** há modelos para: convite de conexão no LinkedIn, primeira mensagem para o recrutador, envio de currículo, follow-up após candidatura, follow-up após entrevista, agradecimento por conexão, agradecimento após entrevista e pedido de feedback sobre o processo. Você também pode criar os seus.

Variáveis disponíveis: `{{recruiterName}}`, `{{companyName}}`, `{{jobTitle}}`, `{{applicationDate}}`, `{{candidateName}}`, `{{relevantSkills}}`, `{{candidatePitch}}`, `{{candidateSummary}}`, `{{candidateHighlights}}` e `{{portfolioUrl}}`. Parágrafos cujos dados estão em branco são removidos automaticamente, então a mensagem continua coerente.

Abra a mensagem a partir de um contato ou de uma candidatura para que tudo venha preenchido. O JobTrack **já escolhe o modelo certo para o momento**, olhando a etapa da vaga e o status do contato, e explica o porquê:

| Situação                                             | Modelo sugerido                     |
| ---------------------------------------------------- | ----------------------------------- |
| Você ainda não está conectado com a pessoa           | Convite de conexão no LinkedIn      |
| A pessoa aceitou o convite                           | Agradecimento por conexão           |
| Já são conectados, mas ainda não falaram desta vaga  | Primeira mensagem para recrutador   |
| Mensagem, currículo ou pedido de feedback enviado    | Follow-up após candidatura          |
| A pessoa respondeu e ainda não recebeu seu currículo | Envio de currículo                  |
| Entrevista hoje ou ontem, e você ainda não escreveu  | Agradecimento após entrevista       |
| Em entrevista ou avaliação técnica há mais tempo     | Follow-up após entrevista           |
| Processo reprovado                                   | Pedido de feedback sobre o processo |

Trocou o contato ou a candidatura no diálogo? A sugestão acompanha. Escolheu outro modelo? O app respeita a sua escolha e mostra o botão **Usar sugestão** caso queira voltar. Em propostas, contratações e desistências nenhum modelo é sugerido.

**Copiar e registrar envio** copia o texto e já registra a interação, então na próxima vez a sugestão já avança para o passo seguinte.

### 7. Aprenda com as recusas

Ao mover um processo para **Reprovado**, o app pergunta **"Por que não seguiu?"**: os motivos (experiência, desempenho técnico, stack, idioma, comunicação, fit cultural, pretensão salarial, localização, perfil, vaga preenchida ou cancelada, outro), se a empresa deu feedback e a sua análise.

A página **Recusas e aprendizados** mostra em que etapa os processos param e os motivos mais comuns, e gera um **relatório em Markdown** para colar em uma IA (ChatGPT, Claude etc.) e montar um plano de melhoria. O relatório nunca inclui nomes ou contatos de recrutadores, e você pode ocultar os nomes das empresas.

### Atalhos de teclado

| Tecla           | Ação                           |
| --------------- | ------------------------------ |
| `N`             | Nova candidatura               |
| `/` ou `Ctrl+K` | Busca global                   |
| `Esc`           | Fecha janelas, painéis e menus |

---

## Seus dados: onde ficam, backup e vários navegadores

### Duas formas de guardar

| Como você abre o JobTrack                                  | Onde os dados ficam                                                                    | Vários navegadores? |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------- |
| `npm run app` (ou `npm start`)                             | **Banco de dados JSON**: o arquivo `data/jobtrack-db.json`, dentro da pasta do projeto | ✅ Sim, ao vivo     |
| Site publicado (Vercel, Netlify...) ou `npm run start:web` | **Navegador** (localStorage), só naquele navegador e naquele endereço                  | ❌ Não              |

O app descobre sozinho qual usar: se o servidor do banco responder, usa o banco; se não, usa o navegador. O rodapé da barra lateral mostra qual está ativo, e os detalhes ficam em **Dados e configurações → Armazenamento**.

### Usar em mais de um navegador

Com o JobTrack aberto por `npm run app`, acesse **http://localhost:4300** em quantos navegadores quiser (Chrome, Edge, Firefox...). Todos usam o mesmo arquivo e se atualizam sozinhos quando um deles salva algo.

- **Edições ao mesmo tempo:** cada gravação sabe em que versão se baseou. Se outro navegador salvou antes, o app junta as duas versões: o que mudou de um lado entra, o que mudou dos dois lados fica com a edição mais recente, e uma exclusão não apaga um registro que foi editado no outro navegador.
- **Servidor desligado:** um navegador que já usa o banco mostra um aviso e bloqueia alterações, em vez de salvar escondido e criar duas versões diferentes. O aviso oferece **Tentar novamente** e **Usar dados deste navegador**.

### Trazer dados que já estão no navegador

- **Automático:** na primeira vez em que o banco é usado e está vazio, os dados salvos naquele navegador são copiados para ele.
- **Outro navegador com dados próprios:** o app oferece **Mesclar** (a opção também fica em **Armazenamento**). Nada é duplicado.
- **Dados em outro endereço** (por exemplo, no site publicado): o navegador guarda dados separados por endereço. Abra o endereço antigo e use **Dados e configurações → Exportar backup (JSON)**; depois, no JobTrack com o banco, use **Importar backup → Mesclar**.

### Backup e restauração

- **Exportar backup (JSON)** gera o arquivo `jobtrack-backup-AAAA-MM-DD.json` com tudo. Guarde-o em um lugar seguro, por exemplo numa pasta sincronizada com a nuvem.
- **Importar backup** valida o arquivo e permite **Mesclar** (sem duplicar; a versão mais recente de cada registro vence) ou **Substituir** tudo.
- O banco de dados JSON também guarda sozinho **uma cópia por dia** em `data/backups/` (dos últimos 30 dias), antes da primeira gravação do dia.
- **Exportar candidaturas (CSV)** gera uma planilha que abre no Excel ou no Google Planilhas.

### Outras opções

- **Modo temporário** (em **Armazenamento**): trabalha só na aba atual, vazio ou com uma cópia dos seus dados. Bom para testar sem mexer nos dados reais; tudo some quando a aba é fechada.
- **Levar só o perfil para outro lugar:** use **Exportar perfil** e **Importar perfil**, em **Meu perfil**.
- **Acessar pelo celular na mesma rede:** inicie com a variável `JOBTRACK_HOST=0.0.0.0` (no macOS/Linux, `JOBTRACK_HOST=0.0.0.0 npm run app`) e acesse `http://IP-do-computador:4300`. ⚠️ Não há senha: use só em uma rede de confiança.

### Privacidade

- Os dados nunca saem do seu computador, a menos que você exporte e compartilhe um arquivo.
- Por padrão, o servidor do banco aceita apenas conexões do próprio computador e recusa requisições vindas de outros sites.
- Senhas, tokens ou credenciais de serviços externos nunca são armazenados.
- A pasta `data/` e os arquivos exportados (`jobtrack-backup-*.json`, `jobtrack-perfil*.json`, `jobtrack-recusas-*.md`, `jobtrack-candidaturas-*.csv`) estão no `.gitignore`. **Se você fizer um fork, seus dados não vão parar no GitHub por engano.**

---

## Publicar online para outras pessoas usarem

O build gera um site estático em `dist/jobtrack/browser`, que dá para publicar de graça e compartilhar o link. **No site publicado não existe banco de dados JSON**: cada pessoa guarda os próprios dados no próprio navegador. Ninguém vê os dados de ninguém e nada fica no servidor.

| Plataforma                     | Como publicar                                                                                                                                                                                             |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vercel**                     | Importe o repositório. O `vercel.json` já define o build (`npm run build`), a pasta de saída, o redirecionamento de rotas e os cabeçalhos de segurança.                                                   |
| **Netlify**                    | Importe o repositório. O `netlify.toml` já define o build, a pasta, o Node 24 e o redirecionamento de rotas.                                                                                              |
| **Cloudflare Pages**           | Build command `npm run build`, output directory `dist/jobtrack/browser` e variável `NODE_VERSION=24`. Os arquivos `public/_redirects` e `public/_headers` cuidam das rotas e dos cabeçalhos de segurança. |
| **Qualquer servidor estático** | Publique `dist/jobtrack/browser` e configure o fallback `/* → /index.html`.                                                                                                                               |

---

## Solução de problemas

<details>
<summary><strong>"A porta já está em uso"</strong></summary>

Outro JobTrack (ou outro programa) já está usando a porta 4300. Feche o outro terminal ou escolha outra porta: `JOBTRACK_PORT=4400 npm run app` no macOS/Linux, ou `$env:JOBTRACK_PORT=4400; npm run app` no PowerShell.

</details>

<details>
<summary><strong>Aviso "Não foi possível conectar ao banco de dados JSON"</strong></summary>

O servidor está desligado. Rode `npm run app` (ou `npm start`) e clique em **Tentar novamente**. Para continuar sem o banco por enquanto, clique em **Usar dados deste navegador**; você volta ao banco depois em **Dados e configurações → Armazenamento**.

</details>

<details>
<summary><strong>Meus dados antigos não apareceram</strong></summary>

O navegador guarda dados separados por endereço: `localhost:4200`, `localhost:4300` e o site publicado são "lugares" diferentes. Abra o endereço onde os dados estavam, exporte um backup e importe-o com **Mesclar** no JobTrack com o banco. Veja [Trazer dados que já estão no navegador](#trazer-dados-que-já-estão-no-navegador).

</details>

<details>
<summary><strong>O servidor não inicia e diz que o arquivo não é um JSON válido</strong></summary>

O arquivo `data/jobtrack-db.json` foi alterado à mão ou corrompido. O servidor se recusa a iniciar para não sobrescrever nada. Corrija o arquivo ou substitua-o pela cópia mais recente de `data/backups/`.

</details>

<details>
<summary><strong>Onde está o arquivo do banco?</strong></summary>

Em `data/jobtrack-db.json`, dentro da pasta do projeto. O caminho completo aparece no terminal ao iniciar e em **Dados e configurações → Armazenamento**. Para guardar em outro lugar (por exemplo, numa pasta sincronizada), defina a variável `JOBTRACK_DB` com o caminho do arquivo.

</details>

<details>
<summary><strong>Como atualizar para uma versão nova?</strong></summary>

Por segurança, exporte um backup. Depois baixe a nova versão (ou rode `git pull`), rode `npm install` e `npm run app`. A pasta `data/` é mantida, e os dados antigos são migrados automaticamente para o formato novo.

</details>

---

## Para desenvolvedores

### Requisitos

- Node.js `^22.22.3`, `^24.15.0` ou `>=26` (veja `.nvmrc`) e npm 10+.

### Scripts

| Comando                           | Descrição                                                                   |
| --------------------------------- | --------------------------------------------------------------------------- |
| `npm start`                       | Desenvolvimento: banco de dados JSON (porta 4300) + `ng serve` (porta 4200) |
| `npm run start:web`               | Só o `ng serve`, sem o banco (o app usa o navegador)                        |
| `npm run app`                     | Build de produção + servidor com o banco em http://localhost:4300           |
| `npm run db`                      | Só o servidor do banco (serve o último build, se existir)                   |
| `npm run build`                   | Build de produção em `dist/jobtrack/browser`                                |
| `npm test`                        | Testes unitários (Vitest) em modo watch                                     |
| `npm run test:ci`                 | Testes unitários uma vez + testes do servidor                               |
| `npm run test:server`             | Testes do servidor do banco (`node --test`)                                 |
| `npm run lint`                    | ESLint (TypeScript, templates e acessibilidade)                             |
| `npm run format` / `format:check` | Prettier                                                                    |

Com `npm start`, o `ng serve` repassa `/api` para o servidor do banco (`proxy.conf.json`). Argumentos extras vão para o `ng serve`, por exemplo `npm start -- --port 4201`.

### Stack

- **Angular 22**: componentes standalone, Signals, zoneless, `OnPush`, formulários reativos tipados e lazy loading.
- **TypeScript** estrito (`strict`, `strictTemplates`, sem `any`).
- **Angular CDK** (drag & drop, dialogs, menus, clipboard), **Lucide** (ícones) e **Chart.js** (gráficos).
- **SCSS** com design tokens (CSS custom properties).
- **Node.js puro** no servidor do banco, sem nenhuma dependência de runtime além do próprio Node.
- **Vitest** + jsdom, `node:test`, **ESLint** (angular-eslint) e **Prettier**.

### Arquitetura

```
src/app
├── core
│   ├── models/        Entidades e tipos (Application, Company, RecruiterContact, ApplicationContact,
│   │                  Interaction, FollowUp, TimelineEvent, MessageTemplate, UserSettings, AppData)
│   ├── domain/        Regras de negócio PURAS: (dados, contexto) → novos dados. Sem Angular, 100% testáveis
│   ├── persistence/   DataRepository (abstração), WebStorageRepository, ServerRepository (banco JSON),
│   │                  merge de 3 vias entre navegadores, validação/normalização, migrações e backup
│   ├── services/      DataStore (estado em Signals), fachadas por área, tema, toasts, relógio, backup
│   └── utils/         Datas, URLs, texto, CSV, download
├── shared/            Componentes de UI, dialogs/drawers, pipes, validadores de formulário
├── features/          Páginas e dialogs por área + ActionsService (fluxos com dialogs)
├── layout/            Shell (sidebar, topbar, notificações) e busca global
└── testing/           Utilitários de teste (persistência em memória)

server/                Servidor do banco de dados JSON (Node puro) + testes
scripts/dev.mjs        `npm start`: banco + ng serve lado a lado
```

**Fluxo de dados:** os componentes chamam serviços; os serviços executam uma operação pura do domínio via `DataStore.run()`; o novo estado é publicado num signal e salvo de forma assíncrona pelo `DataRepository` ativo (o `PersistenceService` escolhe entre o banco JSON, `localStorage` e `sessionStorage`). As leituras são `computed` sobre o estado.

**Sincronização na nuvem:** a UI e o domínio nunca acessam o armazenamento diretamente. Para usar um backend (Supabase, Firebase, uma API REST), implemente `DataRepository` (`load`, `save`, `clear`, `watch`) e escolha-o no `PersistenceService`. Todas as entidades já têm `id` (UUID), `createdAt` e `updatedAt`, e `mergeThreeWay` / `mergeAppData` já unem versões diferentes dos dados.

### API do servidor do banco

| Rota               | Descrição                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/health`  | `{ app: "jobtrack", file, revision }`, usado pelo app para detectar o servidor                                                       |
| `GET /api/data`    | `{ revision, savedAt, data }` (`data` é `null` com o banco vazio)                                                                    |
| `PUT /api/data`    | Corpo `{ baseRevision, data }`. Responde `{ revision, savedAt }`, ou **409** com os dados atuais quando outro navegador salvou antes |
| `DELETE /api/data` | Apaga os dados (o arquivo anterior fica no backup do dia)                                                                            |
| `GET /api/events`  | Server-Sent Events: envia a `revision` a cada mudança e logo após cada (re)conexão                                                   |

Variáveis de ambiente: `JOBTRACK_PORT` (4300), `JOBTRACK_HOST` (`127.0.0.1`), `JOBTRACK_DB` (`data/jobtrack-db.json`) e `JOBTRACK_STATIC` (`dist/jobtrack/browser`). Com host local, o servidor recusa requisições com outro cabeçalho `Host` (proteção contra DNS rebinding) e gravações vindas de outras origens. As gravações são atômicas (arquivo temporário + renomear).

### Evoluindo o esquema de dados

1. Incremente `CURRENT_SCHEMA_VERSION` em `core/models/app-data.model.ts`.
2. Adicione a migração em `core/persistence/migrations.ts` (`MIGRATIONS[versãoAnterior]`).
3. Ajuste os normalizadores em `core/persistence/data-schema.ts`.

Dados salvos e backups antigos são migrados ao carregar ou importar. Se os dados não puderem ser lidos, o app entra em modo de erro e **bloqueia gravações** para não sobrescrever nada.

### Testes

- **234 testes unitários**: regras de negócio (follow-ups, status, ciclo padrão e histórico, contatos e status da abordagem, candidaturas sem contato, sugestão de mensagem para o momento, recusas e relatório para IA, perfil e tecnologias em comum, modelos de mensagem, timeline, estatísticas, filtros), persistência (validação, migrações v0→v4, backup/merge, storage, repositório do banco JSON, merge de 3 vias), `DataStore` (recarga, modo temporário, falha de leitura, migração para o banco, conflitos e atualizações vindas de outro navegador) e o formulário de candidatura.
- **9 testes do servidor**: gravação, revisões e conflito 409, eventos, validação, proteção contra outros hosts e origens, backup diário e arquivo corrompido.

```bash
npm run test:ci
```

---

## Contribuindo

Contribuições são muito bem-vindas, de correções de texto a funcionalidades novas. Leia o [CONTRIBUTING.md](CONTRIBUTING.md) para preparar o ambiente e conhecer os padrões do projeto. Encontrou uma falha de segurança? Veja o [SECURITY.md](SECURITY.md).

Ideias para os próximos passos:

- notificações do navegador e PWA instalável e offline;
- lembretes por e-mail ou integração com calendário para entrevistas;
- importar vagas a partir do link (LinkedIn, Gupy, Greenhouse, Lever);
- anexos (currículos e cartas) guardados localmente;
- interface em inglês;
- sincronização opcional na nuvem (Supabase/Firebase) usando a abstração `DataRepository`;
- testes end-to-end (Playwright).

## Licença

Distribuído sob a licença [MIT](LICENSE): use, modifique e compartilhe à vontade, mantendo o aviso de copyright.
