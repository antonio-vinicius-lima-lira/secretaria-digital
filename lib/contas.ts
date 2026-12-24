import { z } from 'zod'
import { app, type Papel } from './config.ts'
import { banco, consultar, type Conexao } from './db.ts'
import { ErroHttp, naoEncontrado } from './erros.ts'
import { conferirSenha, gerarHash, hashToken, novoToken } from './senha.ts'

export interface Sessao {
  usuarioId: string
  nome: string
  papel: Papel
  escolaId: string
  escola: string
  plano: string
  limite: number | null
}

const senha = z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres').max(200)
const email = z.string().trim().toLowerCase().pipe(z.email('E-mail inválido'))
export const texto = (max = 120) => z.string().trim().min(1, 'Preencha este campo').max(max)

export const novaEscola = z.object({ escola: texto(), nome: texto(), email, senha })
export const novoUsuario = z.object({ nome: texto(), email, senha, papel: z.enum(app.papeis) })
export const credenciais = z.object({ email, senha: z.string().min(1).max(200) })

export async function criarEscola(d: z.infer<typeof novaEscola>) {
  const hash = await gerarHash(d.senha)
  return (await banco()).tx(async (c) => {
    const [e] = await c.query<{ id: string }>('insert into escolas (nome) values ($1) returning id', [d.escola])
    const [u] = await c.query<{ id: string }>(
      `insert into usuarios (escola_id, nome, email, senha_hash, papel) values ($1, $2, $3, $4, 'gestor') returning id`,
      [e.id, d.nome, d.email, hash])
    return { escolaId: e.id, usuarioId: u.id }
  })
}

const HASH_FALSO = `${'00'.repeat(16)}:${'00'.repeat(64)}`

export async function entrar(d: z.infer<typeof credenciais>) {
  const [{ n }] = await consultar<{ n: number }>(
    `select count(*) n from tentativas_login where email = $1 and em > now() - interval '15 minutes'`, [d.email])
  if (n >= 5) throw new ErroHttp(429, 'Muitas tentativas. Espere 15 minutos e tente de novo.')
  const [u] = await consultar('select id, senha_hash, ativo from usuarios where lower(email) = $1', [d.email])
  // Calcula o hash mesmo sem usuário, para o tempo de resposta não revelar quais e-mails existem.
  const certa = await conferirSenha(d.senha, u?.senha_hash ?? HASH_FALSO)
  if (!u || !certa || !u.ativo) {
    await consultar('insert into tentativas_login (email) values ($1)', [d.email])
    throw new ErroHttp(401, 'E-mail ou senha incorretos')
  }
  await consultar('delete from tentativas_login where email = $1', [d.email])
  return abrirSessao(u.id)
}

export async function abrirSessao(usuarioId: string) {
  const token = novoToken()
  await consultar('delete from sessoes where expira_em < now()')
  await consultar(`insert into sessoes (token_hash, usuario_id, expira_em) values ($1, $2, now() + interval '7 days')`,
    [hashToken(token), usuarioId])
  return token
}

export async function buscarSessao(token: string): Promise<Sessao | null> {
  const [s] = await consultar<Sessao>(
    `select u.id "usuarioId", u.nome, u.papel, e.id "escolaId", e.nome escola, p.nome plano, p.limite
       from sessoes s join usuarios u on u.id = s.usuario_id join escolas e on e.id = u.escola_id
       join planos p on p.codigo = e.plano
      where s.token_hash = $1 and s.expira_em > now() and u.ativo`, [hashToken(token)])
  return s ?? null
}

export const fecharSessao = (token: string) => consultar('delete from sessoes where token_hash = $1', [hashToken(token)])

export const listarUsuarios = (s: Sessao) =>
  consultar('select id, nome, email, papel, ativo from usuarios where escola_id = $1 order by nome', [s.escolaId])

export async function criarUsuario(s: Sessao, d: z.infer<typeof novoUsuario>) {
  const [u] = await consultar<{ id: string }>(
    'insert into usuarios (escola_id, nome, email, senha_hash, papel) values ($1, $2, $3, $4, $5) returning id',
    [s.escolaId, d.nome, d.email, await gerarHash(d.senha), d.papel])
  return u
}

/** Na demonstração pública, ninguém tranca as contas de teste para os próximos visitantes. */
async function protegerDemo(id: string) {
  if (process.env.DEMO !== '1') return
  const [u] = await consultar('select 1 from usuarios where id = $1 and email = any($2::text[])', [id, app.exemplo.map((c) => c.email)])
  if (u) throw new ErroHttp(403, 'Esta é uma conta de demonstração e não pode ser alterada')
}

export async function mudarAcesso(s: Sessao, id: string, ativo: boolean) {
  if (id === s.usuarioId) throw new ErroHttp(422, 'Você não pode bloquear o próprio acesso')
  await protegerDemo(id)
  const [u] = await consultar('update usuarios set ativo = $3 where escola_id = $1 and id = $2 returning id', [s.escolaId, id, ativo])
  if (!u) throw naoEncontrado('Usuário')
  if (!ativo) await consultar('delete from sessoes where usuario_id = $1', [id])
}

/** Trava a linha da escola antes de contar: dois cadastros ao mesmo tempo não furam o limite do plano. */
export async function conferirLimite(c: Conexao, s: Sessao, tabela: 'turmas' | 'alunos' | 'livros') {
  const [p] = await c.query('select p.limite, p.nome from escolas e join planos p on p.codigo = e.plano where e.id = $1 for update of e', [s.escolaId])
  if (p.limite === null) return
  const [{ n }] = await c.query<{ n: number }>(`select count(*) n from ${tabela} where escola_id = $1`, [s.escolaId])
  if (n >= p.limite) throw new ErroHttp(402, `O plano ${p.nome} vai até ${p.limite} ${tabela}`)
}
