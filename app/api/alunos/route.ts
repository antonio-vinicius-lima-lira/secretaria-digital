import { buscarAlunos, criarAluno, novoAluno } from '../../../lib/secretaria.ts'
import { rota } from '../../../lib/web.ts'

export const GET = rota([], ({ sessao, req }) => {
  const q = new URL(req.url).searchParams
  return buscarAlunos(sessao, q.get('busca') ?? '', Number(q.get('pagina')) || 1)
})
export const POST = rota([], async ({ sessao, corpo }) => criarAluno(sessao, await corpo(novoAluno)))
