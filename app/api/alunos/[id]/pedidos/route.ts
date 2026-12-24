import { abrirPedido, listarPedidos, novoPedido } from '../../../../../lib/secretaria.ts'
import { rota } from '../../../../../lib/web.ts'

export const GET = rota([], ({ sessao, params }) => listarPedidos(sessao, params.id))
export const POST = rota([], async ({ sessao, params, corpo }) => abrirPedido(sessao, params.id, await corpo(novoPedido)))
