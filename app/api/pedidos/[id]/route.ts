import { z } from 'zod'
import { apagarPedido, voltarPedido } from '../../../../lib/editar.ts'
import { avancarPedido, SITUACOES, type Situacao } from '../../../../lib/secretaria.ts'
import { rota } from '../../../../lib/web.ts'

const passo = z.object({ de: z.enum(Object.keys(SITUACOES) as [Situacao]), voltar: z.boolean().default(false) })
export const PATCH = rota([], async ({ sessao, params, corpo }) => {
  const { de, voltar } = await corpo(passo)
  return (voltar ? voltarPedido : avancarPedido)(sessao, params.id, de)
})
export const DELETE = rota([], ({ sessao, params }) => apagarPedido(sessao, params.id))
