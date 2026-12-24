import { z } from 'zod'
import { avancarPedido, SITUACOES, type Situacao } from '../../../../lib/secretaria.ts'
import { rota } from '../../../../lib/web.ts'

const passo = z.object({ de: z.enum(Object.keys(SITUACOES) as [Situacao]) })
export const PATCH = rota([], async ({ sessao, params, corpo }) => avancarPedido(sessao, params.id, (await corpo(passo)).de))
