import { apagarTurma, editarTurma } from '../../../../lib/editar.ts'
import { novaTurma } from '../../../../lib/secretaria.ts'
import { rota } from '../../../../lib/web.ts'

export const PATCH = rota([], async ({ sessao, params, corpo }) => editarTurma(sessao, params.id, await corpo(novaTurma)))
export const DELETE = rota([], ({ sessao, params }) => apagarTurma(sessao, params.id))
