import Link from 'next/link'
import { Campo } from '../../../components/Campo.tsx'
import { Formulario } from '../../../components/Formulario.tsx'
import { buscarAlunos, POR_PAGINA } from '../../../lib/secretaria.ts'
import { exigir } from '../../../lib/web.ts'

export const metadata = { title: 'Alunos' }

export default async function Alunos({ searchParams }: { searchParams: Promise<{ busca?: string; pagina?: string }> }) {
  const s = await exigir()
  const q = await searchParams
  const busca = String(q.busca ?? ''); const pagina = Math.max(1, Math.trunc(Number(q.pagina)) || 1)
  const { alunos, total } = await buscarAlunos(s, busca, pagina)
  const ir = (p: number) => `?${new URLSearchParams({ busca, pagina: String(p) })}`
  return (
    <><div className="cabeca"><h1>Alunos</h1><a className="botao leve" href="/api/alunos/exportar" download>Baixar planilha (CSV)</a></div>
      <div className="colunas"><section>
        <form className="busca" role="search"><input type="search" name="busca" defaultValue={busca} placeholder="Nome ou matrícula" aria-label="Buscar por nome ou matrícula" /><button>Buscar</button></form>
        {alunos.length ? <div className="rolar"><table><thead><tr><th>Matrícula</th><th>Nome</th><th>Turma</th></tr></thead>
          <tbody>{alunos.map((a) => <tr key={a.id}><td>{a.numero}</td><td><Link href={`/painel/alunos/${a.id}`}>{a.nome}</Link></td><td>{a.turma ?? <span className="etiqueta ruim">Sem turma</span>}</td></tr>)}</tbody></table></div>
          : <p className="vazio">{busca ? `Ninguém encontrado para “${busca}”.` : 'Nenhum aluno cadastrado.'}</p>}
        <p className="paginas"><small>{total} {total === 1 ? 'aluno' : 'alunos'}</small>{pagina > 1 && <Link href={ir(pagina - 1)}>Anterior</Link>}{pagina * POR_PAGINA < total && <Link href={ir(pagina + 1)}>Próxima</Link>}</p>
      </section>
      <aside><h2>Novo aluno</h2><Formulario url="/api/alunos" botao="Cadastrar" sucesso="Aluno cadastrado">
        <Campo rotulo="Nome completo" name="nome" /><Campo rotulo="Nascimento" name="nascimento" type="date" />
        <Campo rotulo="Responsável" name="responsavel" /><Campo rotulo="Contato do responsável" name="contato" type="tel" />
      </Formulario></aside></div></>
  )
}
