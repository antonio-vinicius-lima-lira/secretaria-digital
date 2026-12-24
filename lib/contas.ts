import { z } from 'zod'
import { app, type Papel } from './config.ts'
import { banco, consultar, type Conexao } from './db.ts'
import { ErroHttp, naoEncontrado } from './erros.ts'
import { LOCAL, tentar, type Origem } from './limite.ts'
import { conferirSenha, gerarHash, hashAntigo, hashToken, novoToken, senhaFraca, senhaInicial } from './senha.ts'

export interface Sessao {
  usuarioId: string
  nome: string
  papel: Papel
  escolaId: string
  escola: string
  plano: string
  limite: number | null
  trocarSenha: boolean
  lembrar: boolean
  demo: boolean
}

const senha = z.string().max(200)
export const email = z.string().trim().toLowerCase().pipe(z.email('E-mail inválido'))
export const texto = (max = 120) => z.string().trim().min(1, 'Preencha este campo').max(max)

export const novaEscola = z.object({ escola: texto(), nome: texto(), email, senha })
export const novoUsuario = z.object({ nome: texto(), email, senha, papel: z.enum(app.papeis) })
export const trocaDeSenha = z.object({ atual: z.string().min(1).max(200), nova: senha })
export const credenciais = z.object({ email, senha: z.string().min(1).max(200), lembrar: z.literal('on').optional() })

function exigirSenhaForte(senha: string, pessoais: string[]) {
  const motivo = senhaFraca(senha, pessoais)
  if (motivo) throw new ErroHttp(422, motivo)
}

export async function criarEscola(d: z.infer<typeof novaEscola>) {
  exigirSenhaForte(d.senha, [d.nome, d.email, d.escola])
  const hash = await gerarHash(d.senha)
  return (await banco()).tx(async (c) => {
    const [e] = await c.query<{ id: string }>('insert into escolas (nome) values ($1) returning id', [d.escola])
    const [u] = await c.query<{ id: string }>(
      `insert into usuarios (escola_id, nome, email, senha_hash, papel) values ($1, $2, $3, $4, 'gestor') returning id`,
      [e.id, d.nome, d.email, hash])
    return { escolaId: e.id, usuarioId: u.id }
  })
}

/** Freia quem cria contas em série. */
export const conferirCadastro = (o: Origem) =>
  tentar('+cadastro', o, [{ filtro: 'ambos', max: 5, minutos: 60 }], 'Muitas contas criadas deste lugar. Tente de novo em uma hora.')

const HASH_FALSO = `2:${'00'.repeat(16)}:${'00'.repeat(64)}`
const ESPERE = 'Muitas tentativas. Espere 15 minutos e tente de novo.'
const contaDemo = (email: string) => process.env.DEMO === '1' && app.exemplo.some((c) => c.email === email)

export async function entrar(d: z.infer<typeof credenciais>, o: Origem = LOCAL) {
  const limpar = await tentar(d.email, o, [
    { filtro: 'ambos', max: 5, minutos: 15 }, // a mesma conta, do mesmo lugar
    { filtro: 'rede', max: 100, minutos: 15 }, // muitas contas do mesmo lugar; folga porque a escola inteira sai por uma rede só
    // A mesma conta, de vários lugares. As contas de teste ficam de fora: a senha delas é pública e isso só serviria para travá-las.
    ...(contaDemo(d.email) ? [] : [{ filtro: 'chave' as const, max: 30, minutos: 15 }]),
  ], ESPERE)
  const [u] = await consultar('select id, senha_hash, ativo from usuarios where lower(email) = $1', [d.email])
  // Calcula o hash mesmo sem usuário, para o tempo de resposta não revelar quais e-mails existem.
  const certa = await conferirSenha(d.senha, u?.senha_hash ?? HASH_FALSO)
  if (!u || !certa || !u.ativo) throw new ErroHttp(401, 'E-mail ou senha incorretos')
  await limpar()
  if (hashAntigo(u.senha_hash)) await consultar('update usuarios set senha_hash = $2 where id = $1 and senha_hash = $3', [u.id, await gerarHash(d.senha), u.senha_hash])
  return abrirSessao(u.id, { lembrar: d.lembrar === 'on', aparelho: o.aparelho })
}

export async function abrirSessao(usuarioId: string, { lembrar = false, aparelho = '' } = {}) {
  const token = novoToken()
  await consultar('delete from sessoes where expira_em < now()')
  await consultar(
    `insert into sessoes (token_hash, usuario_id, lembrar, aparelho, expira_em) values ($1, $2, $3::boolean, $4, now() + case when $3::boolean then interval '7 days' else interval '12 hours' end)`,
    [hashToken(token), usuarioId, lembrar, aparelho])
  return token
}

// Sem "manter conectado", duas horas parada encerram a sessão: computador de laboratório é de todos.
const VALIDA = `s.expira_em > now() and (s.lembrar or s.usada_em > now() - interval '2 hours')`

export async function buscarSessao(token: string): Promise<Sessao | null> {
  const hash = hashToken(token)
  const [s] = await consultar<Sessao & { email: string; parada: boolean }>(
    `select u.id "usuarioId", u.nome, u.papel, e.id "escolaId", e.nome escola, p.nome plano, p.limite, u.trocar_senha "trocarSenha",
            s.lembrar, u.email, s.usada_em < now() - interval '5 minutes' parada
       from sessoes s join usuarios u on u.id = s.usuario_id join escolas e on e.id = u.escola_id
       join planos p on p.codigo = e.plano
      where s.token_hash = $1 and ${VALIDA} and u.ativo`, [hash])
  if (!s) return null
  if (s.parada) await consultar('update sessoes set usada_em = now() where token_hash = $1', [hash])
  const { email, parada: _, ...sessao } = s
  return { ...sessao, demo: contaDemo(email) }
}

export interface Aparelho { id: string; aparelho: string; criada_em: Date; usada_em: Date; atual: boolean }

export const listarAparelhos = (s: Sessao, token: string) => consultar<Aparelho>(
  `select s.id, s.aparelho, s.criada_em, s.usada_em, s.token_hash = $2 atual from sessoes s
    where s.usuario_id = $1 and ${VALIDA} order by atual desc, s.usada_em desc limit 20`, [s.usuarioId, hashToken(token)])

export async function sairDosOutros(s: Sessao, token: string) {
  if (s.demo) throw new ErroHttp(403, 'Esta é uma conta de demonstração, usada por várias pessoas')
  await consultar('delete from sessoes where usuario_id = $1 and token_hash <> $2', [s.usuarioId, hashToken(token)])
}

export const fecharSessao = (token: string) => consultar('delete from sessoes where token_hash = $1', [hashToken(token)])

export const listarUsuarios = (s: Sessao) =>
  consultar('select id, nome, email, papel, ativo from usuarios where escola_id = $1 order by nome', [s.escolaId])

export async function criarUsuario(s: Sessao, d: z.infer<typeof novoUsuario>, trocar = true) {
  exigirSenhaForte(d.senha, [d.nome, d.email])
  const [u] = await consultar<{ id: string }>(
    'insert into usuarios (escola_id, nome, email, senha_hash, papel, trocar_senha) values ($1, $2, $3, $4, $5, $6) returning id',
    [s.escolaId, d.nome, d.email, await gerarHash(d.senha), d.papel, trocar])
  return u
}

/** A escola de exemplo é usada por todos os visitantes: dá para criar, mas não para mudar nem apagar. */
export async function conferirEscolaAberta(s: Sessao) {
  if (process.env.DEMO !== '1') return
  const [demo] = await consultar('select 1 from usuarios where escola_id = $1 and email = any($2::text[]) limit 1', [s.escolaId, app.exemplo.map((c) => c.email)])
  if (demo) throw new ErroHttp(403, 'Na escola de demonstração não dá para mudar nem apagar, porque várias pessoas usam. Crie a sua escola para testar.')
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

/** O gestor gera uma senha para quem esqueceu. Ela volta só nesta resposta e vale até o próximo acesso, quando a pessoa cria a dela. */
export async function redefinirSenha(s: Sessao, id: string): Promise<{ senha: string }> {
  if (id === s.usuarioId) throw new ErroHttp(422, 'Troque a própria senha em “Minha senha”')
  await protegerDemo(id)
  const senha = senhaInicial()
  const [u] = await consultar<{ email: string }>(
    'update usuarios set senha_hash = $3, trocar_senha = true where escola_id = $1 and id = $2 returning lower(email) email', [s.escolaId, id, await gerarHash(senha)])
  if (!u) throw naoEncontrado('Usuário')
  await consultar('delete from sessoes where usuario_id = $1', [id])
  // Quem esqueceu a senha costuma ter errado várias vezes: a nova precisa funcionar na hora.
  await consultar('delete from tentativas_login where email = $1', [u.email])
  return { senha }
}

/** Troca a senha e derruba as outras sessões. Devolve o token da sessão nova. */
export async function trocarSenha(s: Sessao, d: z.infer<typeof trocaDeSenha>, o: Origem = LOCAL) {
  await protegerDemo(s.usuarioId)
  const limpar = await tentar(`+senha ${s.usuarioId}`, o, [{ filtro: 'chave', max: 5, minutos: 15 }], ESPERE)
  const [u] = await consultar('select senha_hash, email from usuarios where id = $1', [s.usuarioId])
  if (!(await conferirSenha(d.atual, u.senha_hash))) throw new ErroHttp(422, 'A senha atual está incorreta')
  await limpar()
  if (d.atual === d.nova) throw new ErroHttp(422, 'Escolha uma senha diferente da atual')
  exigirSenhaForte(d.nova, [s.nome, u.email, s.escola])
  await consultar('update usuarios set senha_hash = $2, trocar_senha = false where id = $1', [s.usuarioId, await gerarHash(d.nova)])
  await consultar('delete from sessoes where usuario_id = $1', [s.usuarioId])
  return abrirSessao(s.usuarioId, { lembrar: s.lembrar, aparelho: o.aparelho })
}
