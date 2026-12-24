import { criarUsuario, listarUsuarios, novoUsuario } from '../../../lib/contas.ts'
import { rota } from '../../../lib/web.ts'

export const GET = rota(['gestor'], ({ sessao }) => listarUsuarios(sessao))
export const POST = rota(['gestor'], async ({ sessao, corpo }) => criarUsuario(sessao, await corpo(novoUsuario)))
