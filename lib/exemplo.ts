// Pessoas e contatos inventados. Tudo passa pelas mesmas regras que a API usa.
import { SENHA_EXEMPLO as senha } from './config.ts'
import { abrirSessao, buscarSessao, criarEscola, criarUsuario } from './contas.ts'
import { consultar } from './db.ts'
import { abrirPedido, avancarPedido, criarAluno, criarTurma, matricular } from './secretaria.ts'

export async function criarExemplo() {
  const g = await criarEscola({ escola: 'Escola Técnica Modelo', nome: 'Gustavo Prado', email: 'gestor@exemplo.br', senha })
  const gestor = (await buscarSessao(await abrirSessao(g.usuarioId)))!
  const sec = await criarUsuario(gestor, { nome: 'Marina Lopes', email: 'secretaria@exemplo.br', senha, papel: 'secretaria' }, false)
  const s = (await buscarSessao(await abrirSessao(sec.id)))!
  const [{ ano }] = await consultar<{ ano: number }>('select extract(year from hoje())::int ano')
  const turmas: string[] = []
  for (const [nome, curso, turno, vagas] of [['1º ano A', 'Informática', 'integral', 8], ['2º ano A', 'Informática', 'integral', 10], ['1º ano B', 'Eletrotécnica', 'integral', 8], ['Módulo 1', 'Administração', 'noturno', 12]] as const)
    turmas.push((await criarTurma(s, { nome, curso, turno, vagas, ano })).id)
  const nomes = ['Caio Ferreira', 'Beatriz Nunes', 'Davi Moura', 'Lara Pinheiro', 'Rafael Costa', 'Yasmin Alves', 'Igor Santana', 'Júlia Barros', 'Pedro Cutrim', 'Ana Clara Reis', 'Mateus Viana', 'Sofia Aroucha', 'Lucas Mendonça', 'Isabela Rocha', 'Enzo Carvalho', 'Letícia Ramos', 'Thiago Serra', 'Manuela Dias', 'João Victor Lago', 'Alice Fonseca', 'Bruno Tavares', 'Camila Porto', 'Vitor Azevedo', 'Helena Castro']
  const alunos: string[] = []
  for (const [i, nome] of nomes.entries()) {
    const a = await criarAluno(s, { nome, nascimento: `${ano - 15 - (i % 3)}-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`, responsavel: `Responsável de ${nome.split(' ')[0]}`, contato: `(98) 90000-${String(1000 + i)}` })
    alunos.push(a.id)
    if (i < 22) await matricular(s, a.id, turmas[i < 8 ? 0 : i < 13 ? 1 : i < 19 ? 2 : 3])
  }
  for (const [i, tipo, passos] of [[0, 'declaracao', 2], [4, 'historico', 1], [9, 'boletim', 0], [15, 'declaracao', 0], [2, 'transferencia', 3]] as const) {
    const p = await abrirPedido(s, alunos[i], { tipo })
    for (const de of (['aberto', 'preparo', 'pronto'] as const).slice(0, passos)) await avancarPedido(s, p.id, de)
  }
}
