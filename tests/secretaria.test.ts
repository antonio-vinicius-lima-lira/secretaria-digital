import { afterAll, beforeAll, expect, test } from 'vitest'
import { abrirSessao, buscarSessao, criarEscola, type Sessao } from '../lib/contas.ts'
import { consultar, usarBancoDeTeste, type Banco } from '../lib/db.ts'
import { migrar } from '../lib/migrar.ts'
import { abrirPedido, avancarPedido, buscarAluno, buscarAlunos, cancelarMatricula, celula, consultarProtocolo, criarAluno, criarTurma, historicoMatriculas, listarTurmas, matricular } from '../lib/secretaria.ts'

let b: Banco, s: Sessao, outra: Sessao
const aluno = async (nome = 'Aluno', quem = s) => (await criarAluno(quem, { nome, nascimento: '2010-05-01', responsavel: 'R', contato: '1' })).id
const turma = async (nome: string, vagas: number) => (await criarTurma(s, { nome, curso: 'Info', turno: 'integral', ano: 2026, vagas })).id
beforeAll(async () => {
  b = await usarBancoDeTeste(); await migrar(b)
  const nova = async (email: string) => (await buscarSessao(await abrirSessao((await criarEscola({ escola: 'E', nome: 'G', email, senha: 'senha-forte' })).usuarioId)))!
  s = await nova('a@t.br'); outra = await nova('b@t.br')
})
afterAll(() => b.fechar())

test('10 pedidos ao mesmo tempo não passam de 3 vagas', async () => {
  const t = await turma('Disputada', 3)
  const alunos: string[] = []
  for (let i = 0; i < 10; i++) alunos.push(await aluno(`Disputa ${i}`))
  const r = await Promise.allSettled(alunos.map((a) => matricular(s, a, t)))
  expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(3)
  expect((await listarTurmas(s)).find((x) => x.id === t)?.ocupadas).toBe(3)
})

test('trocar de turma encerra a anterior e guarda o histórico', async () => {
  const [t1, t2, a] = [await turma('T1', 1), await turma('T2', 1), await aluno()]
  await matricular(s, a, t1)
  await expect(matricular(s, a, t1)).rejects.toMatchObject({ status: 409 })
  await matricular(s, a, t2)
  expect((await historicoMatriculas(s, a)).map((m) => m.situacao)).toEqual(['ativa', 'transferida'])
  await cancelarMatricula(s, a)
  expect((await buscarAluno(s, a)).turmaId).toBeNull()
  await expect(cancelarMatricula(s, a)).rejects.toMatchObject({ status: 409 })
})

test('se a turma nova está cheia, o aluno continua na antiga', async () => {
  const [t1, t2, a, x] = [await turma('A', 1), await turma('B', 1), await aluno(), await aluno()]
  await matricular(s, a, t1); await matricular(s, x, t2)
  await expect(matricular(s, a, t2)).rejects.toMatchObject({ status: 409 })
  expect((await buscarAluno(s, a)).turmaId).toBe(t1)
})

test('uma escola não acessa aluno nem turma da outra', async () => {
  const [a, t, deFora] = [await aluno(), await turma('Privada', 5), await aluno('Fora', outra)]
  await expect(buscarAluno(outra, a)).rejects.toMatchObject({ status: 404 })
  await expect(matricular(outra, deFora, t)).rejects.toMatchObject({ status: 404 })
  await expect(consultar('insert into matriculas (escola_id, aluno_id, turma_id) values ($1, $2, $3)', [s.escolaId, deFora, t])).rejects.toMatchObject({ code: '23503' })
})

test('cadastros simultâneos recebem números diferentes', async () => {
  const r = await Promise.all(Array.from({ length: 5 }, () => criarAluno(outra, { nome: 'N', nascimento: '2010-01-01', responsavel: 'R', contato: '1' })))
  expect(new Set(r.map((a) => a.numero)).size).toBe(5)
})

test('pedido anda um passo por vez e dois atendentes não pulam etapa', async () => {
  const p = await abrirPedido(s, await aluno(), { tipo: 'declaracao' })
  const r = await Promise.allSettled([avancarPedido(s, p.id, 'aberto'), avancarPedido(s, p.id, 'aberto')])
  expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
  expect((await consultarProtocolo(p.protocolo))?.situacao).toBe('preparo')
  await expect(avancarPedido(outra, p.id, 'preparo')).rejects.toMatchObject({ status: 409 })
})

test('a consulta pública não mostra dado do aluno', async () => {
  const p = await abrirPedido(s, await aluno('Nome Secreto'), { tipo: 'historico' })
  const r = await consultarProtocolo(p.protocolo.toLowerCase())
  expect(JSON.stringify(r)).not.toMatch(/Secreto|aluno/i)
  expect(await consultarProtocolo('XXXX-XXXX-XXXX')).toBeNull()
})

test('busca trata % como texto e a planilha neutraliza fórmula', async () => {
  expect((await buscarAlunos(s, '%')).total).toBe(0)
  expect((await buscarAlunos(s, 'disputa')).total).toBe(10)
  expect(celula('=1+1')).toBe(`"'=1+1"`)
  expect(celula('a"b')).toBe('"a""b"')
})
