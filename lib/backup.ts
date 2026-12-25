import { app, NOME_PAPEL } from './config.ts'
import type { Sessao } from './contas.ts'
import { banco } from './db.ts'
import type { Aba, Celula } from './excel.ts'
import { SITUACOES, TIPOS } from './secretaria.ts'

type Consulta = [nome: string, colunas: string[], sql: string]

// Troca o código guardado no banco pelo nome que aparece na tela.
const caso = (campo: string, nomes: Record<string, string>) => `case ${campo} ${Object.entries(nomes).map(([k, v]) => `when '${k}' then '${v}'`).join(' ')} end`
const PERFIL = caso('papel', NOME_PAPEL)

export const FORA = ['Senhas.']
const ALUNO = 'a.numero, a.nome aluno'
const CONSULTAS: Consulta[] = [
  ['Alunos', ['Matrícula', 'Nome', 'Nascimento', 'Responsável', 'Contato', 'Cadastrado em'], 'select numero, nome, nascimento, responsavel, contato, criado_em from alunos where escola_id = $1 order by lower(nome), id'],
  ['Turmas', ['Turma', 'Curso', 'Turno', 'Ano', 'Vagas'], 'select nome, curso, turno, ano, vagas from turmas where escola_id = $1 order by ano, curso, nome'],
  ['Matrículas', ['Matrícula', 'Aluno', 'Turma', 'Curso', 'Ano', 'Situação', 'Início', 'Fim'], `select ${ALUNO}, t.nome turma, t.curso, t.ano, m.situacao, m.inicio, m.fim from matriculas m join alunos a on a.id = m.aluno_id join turmas t on t.id = m.turma_id where m.escola_id = $1 order by lower(a.nome), a.id, m.inicio, m.fim nulls last`],
  ['Documentos', ['Protocolo', 'Matrícula', 'Aluno', 'Documento', 'Situação', 'Pedido em'], `select p.protocolo, ${ALUNO}, ${caso('p.tipo', TIPOS)} tipo, ${caso('p.situacao', SITUACOES)} situacao, p.criado_em from pedidos p join alunos a on a.id = p.aluno_id where p.escola_id = $1 order by p.criado_em, p.id`],
  ['Andamento', ['Protocolo', 'Passo', 'Quando', 'Quem'], `select p.protocolo, ${caso('e.situacao', SITUACOES)} passo, e.em, u.nome quem from pedido_eventos e join pedidos p on p.id = e.pedido_id join usuarios u on u.id = e.usuario_id where p.escola_id = $1 order by p.criado_em, p.id, e.em`],
  ['Usuários', ['Nome', 'E-mail', 'Perfil', 'Acesso liberado'], `select nome, email, ${PERFIL} perfil, ativo from usuarios where escola_id = $1 order by lower(nome), id`],
]
export const ABAS = CONSULTAS.map(([nome]) => nome)

/** Tudo o que a escola cadastrou, uma aba por assunto. Senhas nunca saem. */
export async function reunirDados(s: Sessao): Promise<Aba[]> {
  const abas = await (await banco()).tx(async (c) => {
    // As consultas enxergam o mesmo instante: ninguém muda nada no meio do backup.
    await c.query('set transaction isolation level repeatable read, read only')
    const r: Aba[] = []
    for (const [nome, colunas, sql] of CONSULTAS) {
      const linhas = await c.query<Record<string, Celula>>(sql, [s.escolaId])
      r.push({ nome, colunas, linhas: linhas.map((l) => Object.values(l)) })
    }
    return r
  })
  return [{ nome: 'Resumo', colunas: ['Item', 'Valor'], linhas: [['Sistema', app.nome], ['Escola', s.escola], ['Gerado em', new Date()], ['Gerado por', s.nome], ...abas.map((a): Celula[] => [a.nome, a.linhas.length]), ...FORA.map((f): Celula[] => ['Não entra no backup', f])] }, ...abas]
}
