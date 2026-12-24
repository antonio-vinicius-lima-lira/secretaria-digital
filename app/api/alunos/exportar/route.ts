import { exportarAlunos } from '../../../../lib/secretaria.ts'
import { rota } from '../../../../lib/web.ts'

export const GET = rota([], async ({ sessao }) => new Response(await exportarAlunos(sessao), {
  headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="alunos.csv"', 'cache-control': 'no-store' },
}))
