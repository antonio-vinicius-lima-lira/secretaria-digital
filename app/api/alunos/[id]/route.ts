import { apagarAluno, editarAluno } from '../../../../lib/editar.ts'
import { novoAluno } from '../../../../lib/secretaria.ts'
import { rota } from '../../../../lib/web.ts'

export const PATCH = rota([], async ({ sessao, params, corpo }) => editarAluno(sessao, params.id, await corpo(novoAluno)))
export const DELETE = rota([], ({ sessao, params }) => apagarAluno(sessao, params.id))
