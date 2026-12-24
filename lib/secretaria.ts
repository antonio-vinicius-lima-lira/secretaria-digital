import { randomInt } from 'node:crypto'
import { z } from 'zod'
import { conferirLimite, texto, type Sessao } from './contas.ts'
import { banco, consultar, type Conexao } from './db.ts'
import { ErroHttp, naoEncontrado } from './erros.ts'

export const TURNOS = ['matutino', 'vespertino', 'noturno', 'integral'] as const
export const TIPOS = { declaracao: 'Declaração de matrícula', historico: 'Histórico escolar', boletim: 'Boletim', transferencia: 'Transferência' } as const
export const SITUACOES = { aberto: 'Recebido', preparo: 'Em preparo', pronto: 'Pronto para retirar', entregue: 'Entregue' } as const
export type Situacao = keyof typeof SITUACOES
export const PROXIMA: Record<Situacao, Situacao | null> = { aberto: 'preparo', preparo: 'pronto', pronto: 'entregue', entregue: null }

export const novaTurma = z.object({ nome: texto(60), curso: texto(80), turno: z.enum(TURNOS), ano: z.coerce.number().int().min(2000).max(2100), vagas: z.coerce.number().int().min(1).max(200) })
export const novoAluno = z.object({ nome: texto(), nascimento: z.iso.date(), responsavel: texto(), contato: texto(60) })
export const novoPedido = z.object({ tipo: z.enum(Object.keys(TIPOS) as [keyof typeof TIPOS]) })

export interface Turma { id: string; nome: string; curso: string; turno: string; ano: number; vagas: number; ocupadas: number }
export const listarTurmas = (s: Sessao) => consultar<Turma>(
  `select t.id, t.nome, t.curso, t.turno, t.ano, t.vagas, count(m.id) ocupadas
     from turmas t left join matriculas m on m.turma_id = t.id and m.situacao = 'ativa'
    where t.escola_id = $1 group by t.id order by t.ano desc, t.curso, t.nome`, [s.escolaId])

export async function criarTurma(s: Sessao, d: z.infer<typeof novaTurma>) {
  const [t] = await consultar<{ id: string }>(
    'insert into turmas (escola_id, nome, curso, turno, ano, vagas) values ($1, $2, $3, $4, $5, $6) returning id',
    [s.escolaId, d.nome, d.curso, d.turno, d.ano, d.vagas])
  return t
}

export async function criarAluno(s: Sessao, d: z.infer<typeof novoAluno>) {
  return (await banco()).tx(async (c) => {
    await conferirLimite(c, s, 'alunos')
    // conferirLimite já travou a escola, então dois cadastros não pegam o mesmo número.
    const [{ numero }] = await c.query<{ numero: string }>(
      `select to_char(hoje(), 'YYYY') || lpad((coalesce(max(right(numero, 4)::int), 0) + 1)::text, 4, '0') numero
         from alunos where escola_id = $1 and numero like to_char(hoje(), 'YYYY') || '%'`, [s.escolaId])
    const [a] = await c.query<{ id: string; numero: string }>(
      `insert into alunos (escola_id, numero, nome, nascimento, responsavel, contato) values ($1, $2, $3, $4, $5, $6) returning id, numero`,
      [s.escolaId, numero, d.nome, d.nascimento, d.responsavel, d.contato])
    return a
  })
}

export interface Aluno { id: string; numero: string; nome: string; nascimento: string; responsavel: string; contato: string; turmaId: string | null; turma: string | null }
const ALUNO = `select a.id, a.numero, a.nome, a.nascimento, a.responsavel, a.contato, t.id "turmaId", t.nome || ' · ' || t.curso turma
  from alunos a left join matriculas m on m.aluno_id = a.id and m.situacao = 'ativa' left join turmas t on t.id = m.turma_id where a.escola_id = $1`

export const POR_PAGINA = 20
export async function buscarAlunos(s: Sessao, busca = '', pagina = 1) {
  // % e _ digitados na busca são texto comum, não curinga.
  const filtro = `%${busca.trim().replace(/[\\%_]/g, '\\$&')}%`
  const [{ total }] = await consultar<{ total: number }>('select count(*) total from alunos a where escola_id = $1 and (nome ilike $2 or numero like $2)', [s.escolaId, filtro])
  const alunos = await consultar<Aluno>(`${ALUNO} and (a.nome ilike $2 or a.numero like $2) order by lower(a.nome), a.id limit $3 offset $4`,
    [s.escolaId, filtro, POR_PAGINA, (Math.max(1, pagina) - 1) * POR_PAGINA])
  return { alunos, total }
}

export async function buscarAluno(s: Sessao, id: string) {
  const [a] = await consultar<Aluno>(`${ALUNO} and a.id = $2`, [s.escolaId, id])
  if (!a) throw naoEncontrado('Aluno')
  return a
}

export const historicoMatriculas = (s: Sessao, aluno: string) => consultar<{ id: string; turma: string; situacao: string; inicio: string; fim: string | null }>(
  `select m.id, t.nome || ' · ' || t.curso || ', ' || t.ano turma, m.situacao, m.inicio, m.fim
     from matriculas m join turmas t on t.id = m.turma_id where m.escola_id = $1 and m.aluno_id = $2 order by m.fim desc nulls first`, [s.escolaId, aluno])

/** Matricula ou troca de turma. A trava na turma impede que dois atendentes ocupem a mesma última vaga. */
export async function matricular(s: Sessao, aluno: string, turma: string) {
  await buscarAluno(s, aluno)
  return (await banco()).tx(async (c) => {
    const [t] = await c.query<{ vagas: number }>('select vagas from turmas where escola_id = $1 and id = $2 for update', [s.escolaId, turma])
    if (!t) throw naoEncontrado('Turma')
    const [atual] = await c.query(`select turma_id from matriculas where aluno_id = $1 and situacao = 'ativa' for update`, [aluno])
    if (atual?.turma_id === turma) throw new ErroHttp(409, 'O aluno já está nesta turma')
    const [{ n }] = await c.query<{ n: number }>(`select count(*) n from matriculas where turma_id = $1 and situacao = 'ativa'`, [turma])
    if (n >= t.vagas) throw new ErroHttp(409, 'Não há mais vagas nesta turma')
    await encerrar(c, aluno, 'transferida')
    await c.query('insert into matriculas (escola_id, aluno_id, turma_id) values ($1, $2, $3)', [s.escolaId, aluno, turma])
  })
}
const encerrar = (c: Conexao, aluno: string, situacao: 'transferida' | 'cancelada') =>
  c.query(`update matriculas set situacao = $2, fim = hoje() where aluno_id = $1 and situacao = 'ativa' returning id`, [aluno, situacao])

export async function cancelarMatricula(s: Sessao, aluno: string) {
  await buscarAluno(s, aluno)
  if (!(await encerrar(await banco(), aluno, 'cancelada')).length) throw new ErroHttp(409, 'O aluno não tem matrícula ativa')
}

const LETRAS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ' // sem 0, O, 1 e I, que se confundem ao ditar
export const novoProtocolo = () => Array.from({ length: 12 }, (_, i) => (i && i % 4 === 0 ? '-' : '') + LETRAS[randomInt(LETRAS.length)]).join('')

export async function abrirPedido(s: Sessao, aluno: string, d: z.infer<typeof novoPedido>) {
  await buscarAluno(s, aluno)
  return (await banco()).tx(async (c) => {
    const [p] = await c.query<{ id: string; protocolo: string }>(
      'insert into pedidos (escola_id, aluno_id, tipo, protocolo) values ($1, $2, $3, $4) returning id, protocolo', [s.escolaId, aluno, d.tipo, novoProtocolo()])
    await c.query(`insert into pedido_eventos (pedido_id, situacao, usuario_id) values ($1, 'aberto', $2)`, [p.id, s.usuarioId])
    return p
  })
}

export interface Pedido { id: string; protocolo: string; tipo: keyof typeof TIPOS; situacao: Situacao; criado_em: Date; alunoId: string; aluno: string }
export const listarPedidos = (s: Sessao, aluno?: string) => consultar<Pedido>(
  `select p.id, p.protocolo, p.tipo, p.situacao, p.criado_em, a.id "alunoId", a.nome aluno from pedidos p join alunos a on a.id = p.aluno_id
    where p.escola_id = $1 and case when $2::uuid is null then p.situacao <> 'entregue' else p.aluno_id = $2::uuid end order by p.criado_em`, [s.escolaId, aluno ?? null])

/** Avança um passo. "de" é o passo que a pessoa viu na tela: se outro atendente já avançou, avisa em vez de pular etapa. */
export async function avancarPedido(s: Sessao, id: string, de: Situacao) {
  const para = PROXIMA[de]
  if (!para) throw new ErroHttp(409, 'Este pedido já foi entregue')
  return (await banco()).tx(async (c) => {
    const [p] = await c.query('update pedidos set situacao = $4 where escola_id = $1 and id = $2 and situacao = $3 returning id', [s.escolaId, id, de, para])
    if (!p) throw new ErroHttp(409, 'O pedido mudou enquanto você olhava. Atualize a página.')
    await c.query('insert into pedido_eventos (pedido_id, situacao, usuario_id) values ($1, $2, $3)', [id, para, s.usuarioId])
  })
}

/** Consulta pública: devolve só tipo, datas e situação. Nenhum dado do aluno. */
export async function consultarProtocolo(codigo: string) {
  const [p] = await consultar<{ id: string; tipo: keyof typeof TIPOS; situacao: Situacao; escola: string }>(
    'select p.id, p.tipo, p.situacao, e.nome escola from pedidos p join escolas e on e.id = p.escola_id where p.protocolo = $1', [codigo.trim().toUpperCase()])
  if (!p) return null
  const { id, ...resto } = p
  return { ...resto, eventos: await consultar<{ situacao: Situacao; em: Date }>('select situacao, em from pedido_eventos where pedido_id = $1 order by em', [id]) }
}

export async function resumo(s: Sessao) {
  const [r] = await consultar<{ alunos: number; matriculados: number; vagas: number; pedidos: number }>(
    `select (select count(*) from alunos where escola_id = $1) alunos,
            (select count(*) from matriculas where escola_id = $1 and situacao = 'ativa') matriculados,
            (select coalesce(sum(vagas), 0) from turmas where escola_id = $1) vagas,
            (select count(*) from pedidos where escola_id = $1 and situacao <> 'entregue') pedidos`, [s.escolaId])
  return r
}

/** Texto que começa com = + - @ vira fórmula no Excel; o apóstrofo impede. */
export const celula = (v: unknown) => {
  const t = String(v ?? '')
  return `"${(/^[=+\-@\t\r]/.test(t) ? `'${t}` : t).replaceAll('"', '""')}"`
}
export async function exportarAlunos(s: Sessao) {
  const alunos = await consultar<Aluno>(`${ALUNO} order by lower(a.nome)`, [s.escolaId])
  const linhas = alunos.map((a) => [a.numero, a.nome, a.nascimento.split('-').reverse().join('/'), a.responsavel, a.contato, a.turma ?? 'Sem turma'])
  return '\uFEFF' + [['Matrícula', 'Nome', 'Nascimento', 'Responsável', 'Contato', 'Turma'], ...linhas].map((l) => l.map(celula).join(';')).join('\r\n')
}
