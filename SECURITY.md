# Política de segurança

## Como relatar uma vulnerabilidade

**Não abra uma issue pública** para relatar falhas de segurança.

Use o relato privado do GitHub: na página do repositório, vá em **Security → Report a vulnerability** e descreva:

- o que é a falha e qual o impacto;
- o passo a passo para reproduzir;
- a versão ou o commit afetado.

Vamos responder assim que possível e combinar com você quando a correção e o aviso serão publicados.

## Escopo

O JobTrack roda no computador de cada pessoa. Interessam especialmente:

- o servidor do banco de dados JSON (`server/`): acesso a arquivos fora das pastas permitidas, requisições de outros sites ou outros hosts aceitas, perda ou corrupção de dados;
- injeção de código (XSS) a partir de dados cadastrados ou de backups importados;
- injeção de fórmulas no CSV exportado;
- qualquer forma de dados saírem do computador sem a ação da pessoa.

Fora do escopo: rodar o servidor com `JOBTRACK_HOST=0.0.0.0` em redes não confiáveis (o README avisa que ele não tem senha) e ataques que exigem acesso ao computador da pessoa.
