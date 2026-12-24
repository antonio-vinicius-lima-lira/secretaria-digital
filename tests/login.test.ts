import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { scryptSync } from 'node:crypto'
import { app } from '../lib/config.ts'
import { abrirSessao, buscarSessao, conferirCadastro, criarEscola, criarUsuario, entrar, listarAparelhos, sairDosOutros, trocarSenha, type Sessao } from '../lib/contas.ts'
import { consultar, usarBancoDeTeste, type Banco } from '../lib/db.ts'
import { migrar } from '../lib/migrar.ts'
import { senhaFraca } from '../lib/senha.ts'

let b: Banco, id: string
const senha = 'cajueiro-na-praia'
const rede = (r: string) => ({ rede: r, aparelho: 'Chrome em Windows' })
const errar = (email = 'g@t.br', r = 'A') => entrar({ email, senha: 'errada' }, rede(r)).then(() => 200, (e) => e.status)

beforeAll(async () => { b = await usarBancoDeTeste(); await migrar(b); id = (await criarEscola({ escola: 'Um', nome: 'Gil', email: 'g@t.br', senha })).usuarioId })
beforeEach(() => consultar('delete from tentativas_login'))
afterAll(() => b.fechar())

test('erros de uma rede não travam a pessoa em outra', async () => {
  for (let i = 0; i < 5; i++) expect(await errar()).toBe(401)
  expect(await errar()).toBe(429)
  await expect(entrar({ email: 'g@t.br', senha }, rede('B'))).resolves.toBeTruthy()
})

test('vinte pedidos ao mesmo tempo não furam o limite de cinco', async () => {
  const r = await Promise.all(Array.from({ length: 20 }, () => errar()))
  expect(r.filter((x) => x === 401).length).toBeLessThanOrEqual(5)
})

test('para quem ataca uma conta de muitas redes e quem testa muitas contas de uma rede', async () => {
  await consultar(`insert into tentativas_login (email, origem) select 'g@t.br', 'r' || n from generate_series(1, 30) n`)
  expect(await errar('g@t.br', 'nova')).toBe(429)
  await consultar(`insert into tentativas_login (email, origem) select 'x' || n, 'Z' from generate_series(1, 100) n`)
  expect(await errar('qualquer@t.br', 'Z')).toBe(429)
})

test('na demonstração, ninguém trava a conta de teste para os outros', async () => {
  await criarEscola({ escola: 'Demo', nome: 'Gustavo', email: 'gestor@exemplo.br', senha })
  await consultar(`insert into tentativas_login (email, origem) select 'gestor@exemplo.br', 'r' || n from generate_series(1, 40) n`)
  process.env.DEMO = '1'
  const token = await entrar({ email: 'gestor@exemplo.br', senha }, rede('B')).finally(() => { delete process.env.DEMO })
  expect(token).toBeTruthy()
})

test('sessão parada cai em duas horas; a de "manter conectado" continua', async () => {
  const curta = await entrar({ email: 'g@t.br', senha }), longa = await entrar({ email: 'g@t.br', senha, lembrar: 'on' })
  await consultar(`update sessoes set usada_em = now() - interval '3 hours'`)
  expect(await buscarSessao(curta)).toBeNull()
  expect((await buscarSessao(longa))?.lembrar).toBe(true)
})

test('usar a sessão renova o prazo de duas horas', async () => {
  const t = await abrirSessao(id)
  await consultar(`update sessoes set usada_em = now() - interval '1 hour'`)
  expect(await buscarSessao(t)).toBeTruthy()
  await consultar(`update sessoes set usada_em = usada_em - interval '90 minutes'`)
  expect(await buscarSessao(t)).toBeTruthy()
})

test('sair dos outros aparelhos mantém o atual', async () => {
  await consultar('delete from sessoes')
  const a = await entrar({ email: 'g@t.br', senha }, rede('A')), outro = await entrar({ email: 'g@t.br', senha }, rede('B'))
  const s = (await buscarSessao(a))!
  expect((await listarAparelhos(s, a)).map((x) => x.atual)).toEqual([true, false])
  await sairDosOutros(s, a)
  expect(await buscarSessao(a)).toBeTruthy()
  expect(await buscarSessao(outro)).toBeNull()
})

test('com a sessão roubada não dá para testar a senha atual sem parar', async () => {
  const s = (await buscarSessao(await abrirSessao(id))) as Sessao
  for (let i = 0; i < 5; i++) await expect(trocarSenha(s, { atual: 'x', nova: 'girassol-azul' })).rejects.toMatchObject({ status: 422 })
  await expect(trocarSenha(s, { atual: senha, nova: 'girassol-azul' })).rejects.toMatchObject({ status: 429 })
})

test('hash antigo entra e é refeito mais forte', async () => {
  const sal = Buffer.alloc(16, 7)
  await consultar('update usuarios set senha_hash = $2 where id = $1', [id, `${sal.toString('hex')}:${scryptSync(senha, sal, 64).toString('hex')}`])
  await entrar({ email: 'g@t.br', senha })
  expect((await consultar('select senha_hash h from usuarios where id = $1', [id]))[0].h).toMatch(/^2:/)
  await expect(entrar({ email: 'g@t.br', senha })).resolves.toBeTruthy()
})

test('freia contas criadas em série', async () => {
  for (let i = 0; i < 5; i++) await conferirCadastro(rede('A'))
  await expect(conferirCadastro(rede('A'))).rejects.toMatchObject({ status: 429 })
  await expect(conferirCadastro(rede('B'))).resolves.toBeTruthy()
})

test('recusa senha fraca e aceita frase', () => {
  for (const s of ['curta', '1234567890', '0987654321', 'aaaaaaaaaaaa', 'senha12345', 'Professor2026', '19041987000', 'helena2026!'])
    expect(senhaFraca(s, ['Helena Matos', 'helena@x.br']), s).toBeTruthy()
  for (const s of ['cajueiro-na-praia', 'helena-gosta-de-pequi', 'secretaria-exemplo', 'biblioteca-exemplo']) expect(senhaFraca(s, ['Helena Matos']), s).toBeNull()
})

test('quem recebe a senha do gestor precisa trocar no primeiro acesso', async () => {
  const gestor = (await buscarSessao(await abrirSessao(id)))!
  const u = await criarUsuario(gestor, { nome: 'Nova Pessoa', email: 'nova@t.br', senha: 'mangueira-da-rua', papel: app.papeis[1] })
  const s = (await buscarSessao(await abrirSessao(u.id)))!
  expect(s.trocarSenha).toBe(true)
  expect((await buscarSessao(await trocarSenha(s, { atual: 'mangueira-da-rua', nova: 'girassol-azul' })))?.trocarSenha).toBe(false)
})
