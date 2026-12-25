# Secretaria Digital

Sistema administrativo da escola: alunos, vagas, matrículas e pedidos de documentos com protocolo público.

Projeto de portfólio de Antônio Vinicius Lima Lira, inspirado na rotina de uma escola técnica. Não é um sistema oficial de nenhuma instituição. Pessoas e contatos de exemplo são fictícios.

![Tela do sistema](docs/tela.png)

**Tecnologias:** Next.js (App Router e Route Handlers), TypeScript, React, PostgreSQL, Zod e Vitest.

## O que faz

- **Matrícula e troca de turma**, com histórico.
- **Vagas por turma** em tempo real.
- **Fila de documentos** (declaração, histórico, boletim, transferência), com registro de quem mudou cada etapa.
- **Consulta pública por protocolo**, sem mostrar dado do aluno.
- **Busca com paginação e exportação em CSV.**

É um SaaS: cada escola cria a própria conta, tem um plano com limite e só enxerga os próprios dados. A cobrança do plano pago ainda não foi implementada.

## Rodar no computador

Precisa só do Node.js 22.18 ou mais novo. Não precisa instalar banco: sem configuração, o sistema usa um PostgreSQL embutido (PGlite).

```
npm install
npm run dev
```

Abra http://localhost:3000 e entre com secretaria@exemplo.br, gestor@exemplo.br. A senha é `secretaria-exemplo`.

Para recomeçar do zero, pare o sistema e apague a pasta `.dados`.

## Testes

```
npm test
```

São 38 testes, que rodam em um PostgreSQL de verdade: embutido no computador e versão 16 no GitHub Actions.

## Como foi organizado

| Pasta | O que tem |
|---|---|
| `db/` | Tabelas e índices em SQL, aplicados em ordem por `lib/migrar.ts` |
| `lib/secretaria.ts` | Regras do sistema e consultas SQL |
| `lib/editar.ts` | Corrigir e apagar aluno, turma, pedido e conta |
| `lib/backup.ts`, `lib/excel.ts` | Reúne os dados da escola e gera o arquivo Excel, sem biblioteca |
| `lib/contas.ts` | Escolas, usuários, login e limite do plano |
| `lib/web.ts` | Sessão, permissão, validação e erros de todas as rotas |
| `app/api/` | Rotas da API |
| `app/painel/` | Telas |

## API

Todas pedem login e recebem JSON.

| Método | Rota |
|---|---|
| GET | `/api/backup` (Excel) |
| GET, POST | `/api/turmas` |
| PATCH, DELETE | `/api/turmas/:id` |
| GET, POST | `/api/alunos?busca=&pagina=` |
| GET | `/api/alunos/exportar` |
| PATCH, DELETE | `/api/alunos/:id` |
| PUT, DELETE | `/api/alunos/:id/matricula` |
| GET, POST | `/api/alunos/:id/pedidos` |
| PATCH, DELETE | `/api/pedidos/:id` |
| GET, POST | `/api/usuarios` |
| PUT, PATCH | `/api/usuarios/:id` |
| POST | `/api/usuarios/:id/senha` |

## Decisões

- **Duas pessoas não ocupam a mesma última vaga.** A turma é travada com `select ... for update`; o teste dispara 10 matrículas simultâneas para 3 vagas.
- **Um aluno só tem uma matrícula ativa**, garantido por índice único parcial.
- **Dois atendentes não pulam etapa do pedido:** a atualização só vale se a etapa ainda for a que a pessoa viu.
- **Apagar é só para erro de cadastro:** turma com alunos e aluno que já recebeu documento não podem ser apagados.
- **O CSV neutraliza fórmulas**, para um nome começado com `=` não executar no Excel.
- **Uma escola não acessa dados da outra.** As consultas filtram pela escola da sessão, e chaves estrangeiras compostas (`escola_id, id`) ligam os cadastros principais, então o banco recusa misturas nelas.
- **Senha com scrypt, sessão em cookie `HttpOnly` com prefixo `__Host-`** e só o hash do token no banco. Sem "manter conectado", a sessão cai com duas horas parada ou ao fechar o navegador.
- **Limite de tentativas por conta e por rede**, registrado antes de conferir a senha, para pedidos simultâneos não furarem. Errar a senha de alguém não trava a pessoa em outra rede, até 30 erros.
- **Senhas comuns, com o próprio nome ou com menos de 10 caracteres são recusadas.**

## Publicar

1. Crie um banco PostgreSQL, por exemplo no Neon.
2. Importe este repositório na Vercel e cadastre a variável `DATABASE_URL` com o endereço do banco. Para uma demonstração pública, cadastre também `DEMO=1`.
3. Publique. O comando `vercel-build` cria as tabelas e, em um banco vazio, os dados fictícios.

Antes de usar com alunos reais, a escola precisa autorizar e definir as regras de LGPD: quem acessa, por quanto tempo guarda e como apaga.
