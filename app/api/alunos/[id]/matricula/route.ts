import { z } from 'zod'
import { cancelarMatricula, matricular } from '../../../../../lib/secretaria.ts'
import { rota } from '../../../../../lib/web.ts'

export const PUT = rota([], async ({ sessao, params, corpo }) =>
  matricular(sessao, params.id, (await corpo(z.object({ turma: z.uuid() }))).turma))
export const DELETE = rota([], ({ sessao, params }) => cancelarMatricula(sessao, params.id))
