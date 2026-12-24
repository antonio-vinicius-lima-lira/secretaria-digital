import { z } from 'zod'
import { mudarAcesso } from '../../../../lib/contas.ts'
import { edicaoUsuario, editarUsuario } from '../../../../lib/editar.ts'
import { rota } from '../../../../lib/web.ts'

export const PATCH = rota(['gestor'], async ({ sessao, params, corpo }) =>
  mudarAcesso(sessao, params.id, (await corpo(z.object({ ativo: z.boolean() }))).ativo))
export const PUT = rota(['gestor'], async ({ sessao, params, corpo }) => editarUsuario(sessao, params.id, await corpo(edicaoUsuario)))
