// Corrigir e apagar o que já foi cadastrado. Criar e consultar ficam em secretaria.ts.
import { z } from 'zod'
import { conferirEscolaAberta, email, texto, type Sessao } from './contas.ts'
import { banco, consultar } from './db.ts'
import { ErroHttp, naoEncontrado } from './erros.ts'
import { type novaTurma, type novoAluno, type Situacao } from './secretaria.ts'

export const edicaoUsuario = z.object({ nome: texto(), email })
const ANTERIOR: Record<Situacao, Situacao | null> = { aberto: null, preparo: 'aberto', pronto: 'preparo', entregue: 'pronto' }

export async function editarAluno(s: Sessao, id: string, d: z.infer<typeof novoAluno>) {
  await conferirEscolaAberta(s)
  const [a] = await consultar('update alunos set nome = $3, nascimento = $4, responsavel = $5, contato = $6 where escola_id = $1 and id = $2 returning id',
    [s.escolaId, id, d.nome, d.nascimento, d.responsavel, d.contato])
  if (!a) throw naoEncontrado('Aluno')
}

/** Para cadastro repetido ou errado. Quem já recebeu documento da escola fica guardado. */
export async function apagarAluno(s: Sessao, id: string) {
  await conferirEscolaAberta(s)
  return (await banco()).tx(async (c) => {
    const [a] = await c.query('select 1 from alunos where escola_id = $1 and id = $2 for update', [s.escolaId, id])
    if (!a) throw naoEncontrado('Aluno')
    const [p] = await c.query(`select 1 from pedidos where aluno_id = $1 and situacao = 'entregue' limit 1`, [id])
    if (p) throw new ErroHttp(409, 'Este aluno já recebeu documento da escola, então o cadastro precisa ficar guardado. Se ele saiu, cancele a matrícula.')
    await c.query('delete from alunos where id = $1', [id])
  })
}

export async function editarTurma(s: Sessao, id: string, d: z.infer<typeof novaTurma>) {
  await conferirEscolaAberta(s)
  return (await banco()).tx(async (c) => {
    // A mesma trava da matrícula: ninguém entra enquanto as vagas diminuem.
    const [t] = await c.query('select 1 from turmas where escola_id = $1 and id = $2 for update', [s.escolaId, id])
    if (!t) throw naoEncontrado('Turma')
    const [{ n }] = await c.query<{ n: number }>(`select count(*) n from matriculas where turma_id = $1 and situacao = 'ativa'`, [id])
    if (d.vagas < n) throw new ErroHttp(422, `A turma tem ${n} ${n === 1 ? 'aluno' : 'alunos'}. As vagas não podem ser menos que isso.`)
    await c.query('update turmas set nome = $2, curso = $3, turno = $4, ano = $5, vagas = $6 where id = $1', [id, d.nome, d.curso, d.turno, d.ano, d.vagas])
  })
}

export async function buscarTurma(s: Sessao, id: string) {
  const [t] = await consultar<{ id: string; nome: string; curso: string; turno: string; ano: number; vagas: number; antigas: number }>(
    `select id, nome, curso, turno, ano, vagas, (select count(*) from matriculas m where m.turma_id = t.id and situacao <> 'ativa') antigas from turmas t where escola_id = $1 and id = $2`, [s.escolaId, id])
  if (!t) throw naoEncontrado('Turma')
  const alunos = await consultar<{ id: string; nome: string; numero: string }>(
    `select a.id, a.nome, a.numero from matriculas m join alunos a on a.id = m.aluno_id where m.turma_id = $1 and m.situacao = 'ativa' order by lower(a.nome)`, [id])
  return { ...t, alunos }
}

export async function apagarTurma(s: Sessao, id: string) {
  await conferirEscolaAberta(s)
  return (await banco()).tx(async (c) => {
    const [t] = await c.query('select 1 from turmas where escola_id = $1 and id = $2 for update', [s.escolaId, id])
    if (!t) throw naoEncontrado('Turma')
    const [m] = await c.query(`select 1 from matriculas where turma_id = $1 and situacao = 'ativa' limit 1`, [id])
    if (m) throw new ErroHttp(409, 'A turma ainda tem alunos. Troque-os de turma antes de apagar.')
    await c.query('delete from matriculas where turma_id = $1', [id])
    await c.query('delete from turmas where id = $1', [id])
  })
}

/** Desfaz o último passo. "de" é o passo que a pessoa viu na tela, como em avancarPedido. */
export async function voltarPedido(s: Sessao, id: string, de: Situacao) {
  await conferirEscolaAberta(s)
  const para = ANTERIOR[de]
  if (!para) throw new ErroHttp(409, 'Este pedido já está no primeiro passo')
  return (await banco()).tx(async (c) => {
    const [p] = await c.query('update pedidos set situacao = $4 where escola_id = $1 and id = $2 and situacao = $3 returning id', [s.escolaId, id, de, para])
    if (!p) throw new ErroHttp(409, 'O pedido mudou enquanto você olhava. Atualize a página.')
    await c.query('delete from pedido_eventos where pedido_id = $1 and situacao = $2', [id, de])
  })
}

export async function apagarPedido(s: Sessao, id: string) {
  await conferirEscolaAberta(s)
  const [p] = await consultar<{ situacao: Situacao }>('select situacao from pedidos where escola_id = $1 and id = $2', [s.escolaId, id])
  if (!p) throw naoEncontrado('Pedido')
  const [ok] = await consultar(`delete from pedidos where id = $1 and situacao <> 'entregue' returning id`, [id])
  if (!ok) throw new ErroHttp(409, 'Documento entregue não pode ser apagado')
}

/** Corrige nome e e-mail digitados errado. A senha não muda. */
export async function editarUsuario(s: Sessao, id: string, d: z.infer<typeof edicaoUsuario>) {
  await conferirEscolaAberta(s)
  const [u] = await consultar('update usuarios set nome = $3, email = $4 where escola_id = $1 and id = $2 returning id', [s.escolaId, id, d.nome, d.email])
  if (!u) throw naoEncontrado('Usuário')
}
