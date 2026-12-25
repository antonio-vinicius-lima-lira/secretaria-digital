const papeis = ['gestor', 'secretaria'] as const
export type Papel = (typeof papeis)[number]
export const NOME_PAPEL: Record<Papel, string> = { gestor: 'Gestor', secretaria: 'Secretaria' }
export const SENHA_EXEMPLO = 'secretaria-exemplo'

export const app = {
  nome: 'Secretaria Digital',
  descricao: 'Matrículas, vagas e pedidos de documentos da escola, com protocolo para a família acompanhar.',
  papeis,
  menu: [
    { href: '/painel', rotulo: 'Resumo' },
    { href: '/painel/alunos', rotulo: 'Alunos' },
    { href: '/painel/turmas', rotulo: 'Turmas' },
    { href: '/painel/pedidos', rotulo: 'Documentos' },
    { href: '/painel/usuarios', rotulo: 'Usuários', papeis: ['gestor'] },
    { href: '/painel/backup', rotulo: 'Backup' },
  ] as { href: string; rotulo: string; papeis?: Papel[] }[],
  exemplo: [
    { rotulo: 'Secretaria', email: 'secretaria@exemplo.br' },
    { rotulo: 'Gestor', email: 'gestor@exemplo.br' },
  ],
}
