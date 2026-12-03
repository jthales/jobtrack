# Contribuindo com o JobTrack

Obrigado por querer ajudar! O JobTrack existe para facilitar a vida de quem está procurando emprego, e toda contribuição conta: corrigir um texto, relatar um bug, sugerir uma ideia ou escrever código.

## Formas de contribuir

- **Relatar um bug:** abra uma _issue_ com o passo a passo para reproduzir, o que você esperava e o que aconteceu, além do navegador e do sistema operacional.
- **Sugerir uma funcionalidade:** abra uma _issue_ explicando o problema que ela resolve na busca por emprego.
- **Enviar código ou documentação:** abra um _pull request_ (veja abaixo).

> ⚠️ **Nunca cole dados reais** (seu banco de dados, backups, nomes de recrutadores, currículos, prints com informações pessoais) em issues ou pull requests. Use dados fictícios, como os de **Explorar com dados de exemplo**.

## Preparando o ambiente

Requisitos: Node.js `^22.22.3`, `^24.15.0` ou `>=26` (veja `.nvmrc`) e npm 10+.

```bash
git clone <url-do-seu-fork>
cd job-track
npm install
npm start          # banco de dados JSON (porta 4300) + ng serve (http://localhost:4200)
```

Antes de abrir um pull request, rode:

```bash
npm run format     # Prettier
npm run lint       # ESLint
npm run test:ci    # testes unitários + testes do servidor
npm run build      # build de produção
```

## Padrões do projeto

- **TypeScript estrito**: sem `any`, sem `// @ts-ignore`. Prefira tipos explícitos nos modelos e nas funções públicas.
- **Angular moderno**: componentes standalone, Signals, `ChangeDetectionStrategy.OnPush`, `inject()`, control flow (`@if`, `@for`) e formulários reativos tipados.
- **Regras de negócio no domínio**: a lógica fica em funções puras em `src/app/core/domain/` (`(dados, contexto) → novos dados`), sem Angular, e é aplicada pelos serviços via `DataStore.run()`. Componentes não alteram o estado diretamente.
- **Persistência só pela abstração**: a UI e o domínio nunca acessam `localStorage`, `sessionStorage` ou `fetch` diretamente; use o `DataRepository` escolhido pelo `PersistenceService`.
- **Esquema de dados**: mudou a forma dos dados salvos? Incremente `CURRENT_SCHEMA_VERSION`, adicione a migração em `core/persistence/migrations.ts`, ajuste `core/persistence/data-schema.ts` e escreva testes para a migração.
- **Servidor do banco** (`server/`): JavaScript puro com JSDoc, **sem dependências**. Toda mudança de comportamento precisa de teste em `server/jobtrack-server.test.mjs`.
- **Testes**: regras novas ou corrigidas vêm com testes (Vitest em `*.spec.ts` ao lado do código).
- **Ícones**: registre cada ícone Lucide novo em `src/app/core/icons.ts`.
- **Acessibilidade**: rótulos em botões só com ícone, navegação por teclado e contraste nos dois temas.
- **Textos da interface** em português do Brasil; código, nomes e comentários em inglês.

## Privacidade em primeiro lugar

O JobTrack lida com dados pessoais de quem procura emprego. Por isso:

- nada é enviado para servidores de terceiros e nenhuma mensagem é enviada automaticamente;
- não adicione telemetria, analytics, rastreadores ou fontes e scripts de CDNs externas;
- senhas, tokens e credenciais de serviços externos nunca são armazenados;
- **não faça commit** da pasta `data/`, de backups exportados (`jobtrack-backup-*.json`), de perfis (`jobtrack-perfil*.json`), de relatórios (`jobtrack-recusas-*.md`), de CSVs (`jobtrack-candidaturas-*.csv`) ou de currículos. Eles já estão no `.gitignore`; confira o `git status` antes de cada commit.

## Pull requests

1. Faça um fork e crie uma branch a partir de `main` (`git switch -c minha-melhoria`).
2. Mantenha o PR focado em uma mudança só e descreva o problema e a solução.
3. Inclua prints ou um GIF se a mudança for visual (com dados fictícios).

Checklist:

- [ ] `npm run format:check`, `npm run lint`, `npm run test:ci` e `npm run build` passam
- [ ] testes novos ou atualizados para o que mudou
- [ ] README atualizado, se o uso mudou
- [ ] nenhum dado pessoal real no código, nos testes, nos prints ou no histórico de commits

## Licença

Ao contribuir, você concorda que sua contribuição será distribuída sob a [licença MIT](LICENSE) do projeto.
