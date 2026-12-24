import { afterAll, beforeAll, expect, test } from 'vitest'
import { abrirSessao, buscarSessao, criarEscola, criarUsuario, listarUsuarios, type Sessao } from '../lib/contas.ts'
import { consultar, usarBancoDeTeste, type Banco } from '../lib/db.ts'
import { apagarAluno, apagarPedido, apagarTurma, buscarTurma, editarAluno, editarTurma, editarUsuario, voltarPedido } from '../lib/editar.ts'
import { criarExemplo } from '../lib/exemplo.ts'
import { migrar } from '../lib/migrar.ts'
import { abrirPedido, avancarPedido, buscarAluno, cancelarMatricula, consultarProtocolo, criarAluno, criarTurma, historicoMatriculas, matricular } from '../lib/secretaria.ts'

let b: Banco, s: Sessao, fora: Sessao, n = 0
const senha = 'cajueiro-na-praia'
const como = async (id: string) => (await buscarSessao(await abrirSessao(id)))!
const ficha = { nome: 'Aluno Inventado', nascimento: '2010-05-01', responsavel: 'R', contato: '1' }
const aluno = async () => (await criarAluno(s, ficha)).id
const dados = (vagas = 5) => ({ nome: `T${++n}`, curso: 'Info', turno: 'integral' as const, ano: 2026, vagas })
const turma = async (vagas?: number) => (await criarTurma(s, dados(vagas))).id
beforeAll(async () => {
  b = await usarBancoDeTeste(); await migrar(b)
  const nova = async (email: string) => como((await criarEscola({ escola: 'E', nome: 'G', email, senha })).usuarioId)
  s = await nova('a@t.br'); fora = await nova('b@t.br')
})
afterAll(() => b.fechar())

test('os dados do aluno são corrigidos sem mudar o número de matrícula', async () => {
  const id = await aluno(); const { numero } = await buscarAluno(s, id)
  await editarAluno(s, id, { nome: 'Certo', nascimento: '2011-06-02', responsavel: 'Mãe', contato: '2' })
  expect(await buscarAluno(s, id)).toMatchObject({ numero, nome: 'Certo', nascimento: '2011-06-02', responsavel: 'Mãe', contato: '2' })
})

test('cadastro errado some e libera a vaga; quem recebeu documento fica', async () => {
  const [a, t] = [await aluno(), await turma(1)]
  await matricular(s, a, t); await abrirPedido(s, a, { tipo: 'boletim' })
  await apagarAluno(s, a)
  expect((await buscarTurma(s, t)).alunos).toEqual([])
  const c = await aluno(); const p = await abrirPedido(s, c, { tipo: 'boletim' })
  for (const de of ['aberto', 'preparo', 'pronto'] as const) await avancarPedido(s, p.id, de)
  await expect(apagarAluno(s, c)).rejects.toMatchObject({ status: 409 })
  await expect(apagarPedido(s, p.id)).rejects.toMatchObject({ status: 409 })
})

test('as vagas da turma não ficam abaixo dos alunos', async () => {
  const t = await turma(5); await matricular(s, await aluno(), t); await matricular(s, await aluno(), t)
  await expect(editarTurma(s, t, dados(1))).rejects.toMatchObject({ status: 422 })
  await editarTurma(s, t, { ...dados(2), nome: 'Nova' })
  expect(await buscarTurma(s, t)).toMatchObject({ nome: 'Nova', vagas: 2 })
})

test('turma com aluno não é apagada; vazia, sai com o histórico dela', async () => {
  const [a, t] = [await aluno(), await turma()]
  await matricular(s, a, t)
  await expect(apagarTurma(s, t)).rejects.toMatchObject({ status: 409 })
  await cancelarMatricula(s, a)
  expect((await buscarTurma(s, t)).antigas).toBe(1)
  await apagarTurma(s, t)
  expect(await historicoMatriculas(s, a)).toEqual([])
})

test('voltar um passo desfaz a entrega, e o pedido errado some da consulta', async () => {
  const p = await abrirPedido(s, await aluno(), { tipo: 'declaracao' })
  await expect(voltarPedido(s, p.id, 'aberto')).rejects.toMatchObject({ status: 409 })
  await avancarPedido(s, p.id, 'aberto')
  await expect(voltarPedido(s, p.id, 'pronto')).rejects.toMatchObject({ status: 409 }) // tela desatualizada
  await voltarPedido(s, p.id, 'preparo')
  expect((await consultarProtocolo(p.protocolo))!.eventos.map((e) => e.situacao)).toEqual(['aberto'])
  await avancarPedido(s, p.id, 'aberto') // dá para avançar de novo
  await apagarPedido(s, p.id)
  expect(await consultarProtocolo(p.protocolo)).toBeNull()
})

test('outra escola não alcança nada', async () => {
  const [a, t] = [await aluno(), await turma()]; const p = await abrirPedido(s, a, { tipo: 'boletim' })
  for (const f of [() => editarAluno(fora, a, ficha), () => apagarAluno(fora, a), () => editarTurma(fora, t, dados()), () => apagarTurma(fora, t), () => buscarTurma(fora, t), () => apagarPedido(fora, p.id), () => editarUsuario(fora, s.usuarioId, { nome: 'x', email: 'x@t.br' })])
    await expect(f()).rejects.toMatchObject({ status: 404 })
  await avancarPedido(s, p.id, 'aberto')
  await expect(voltarPedido(fora, p.id, 'preparo')).rejects.toMatchObject({ status: 409 })
  const u = await criarUsuario(s, { nome: 'Erado', email: 'u@t.br', senha, papel: 'secretaria' })
  await editarUsuario(s, u.id, { nome: 'Certo', email: 'v@t.br' })
  expect((await listarUsuarios(s)).find((x) => x.id === u.id)).toMatchObject({ nome: 'Certo', email: 'v@t.br' })
})

test('na demonstração pública, a escola de exemplo não pode ser desmontada; as outras podem', async () => {
  await criarExemplo()
  const demo = await como((await consultar<{ id: string }>(`select id from usuarios where email = 'secretaria@exemplo.br'`))[0].id)
  const [alvo] = await consultar<{ id: string }>('select id from alunos where escola_id = $1 limit 1', [demo.escolaId])
  const meu = await aluno()
  process.env.DEMO = '1'
  try {
    await expect(apagarAluno(demo, alvo.id)).rejects.toMatchObject({ status: 403 })
    await apagarAluno(s, meu)
  } finally { delete process.env.DEMO }
})
