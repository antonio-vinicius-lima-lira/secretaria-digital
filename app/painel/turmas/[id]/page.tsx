import Link from 'next/link'
import { Apagar } from '../../../../components/Apagar.tsx'
import { Campo } from '../../../../components/Campo.tsx'
import { Formulario } from '../../../../components/Formulario.tsx'
import { buscarTurma } from '../../../../lib/editar.ts'
import { TURNOS } from '../../../../lib/secretaria.ts'
import { exigir, ou404 } from '../../../../lib/web.ts'

export const metadata = { title: 'Turma' }

export default async function PaginaTurma({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigir()
  const { id } = await params
  const t = await ou404(buscarTurma(s, id))
  return (
    <><div><p><Link href="/painel/turmas">Turmas</Link></p><h1>{t.nome}</h1><p>{t.curso}, {t.turno}, {t.ano}. {t.alunos.length} de {t.vagas} vagas ocupadas</p></div>
      <div className="colunas"><section>
        {t.alunos.length ? <div className="rolar"><table><thead><tr><th>Matrícula</th><th>Nome</th></tr></thead>
          <tbody>{t.alunos.map((a) => <tr key={a.id}><td>{a.numero}</td><td><Link href={`/painel/alunos/${a.id}`}>{a.nome}</Link></td></tr>)}</tbody></table></div> : <p className="vazio">Nenhum aluno nesta turma.</p>}</section>
        <div><aside><h2>Editar turma</h2><Formulario url={`/api/turmas/${id}`} metodo="PATCH" botao="Salvar">
          <Campo rotulo="Turma" name="nome" defaultValue={t.nome} /><Campo rotulo="Curso" name="curso" defaultValue={t.curso} />
          <Campo rotulo="Turno"><select name="turno" defaultValue={t.turno}>{TURNOS.map((x) => <option key={x}>{x}</option>)}</select></Campo>
          <Campo rotulo="Ano letivo" name="ano" type="number" defaultValue={t.ano} /><Campo rotulo="Vagas" name="vagas" type="number" min={Math.max(1, t.alunos.length)} max={200} defaultValue={t.vagas} /></Formulario></aside>
          <aside><h2>Apagar turma</h2>{t.alunos.length ? <p>Troque os alunos de turma antes de apagar.</p>
            : <Apagar url={`/api/turmas/${id}`} botao="Apagar turma" nome={t.nome} irPara="/painel/turmas" digitar={t.antigas ? t.nome : undefined}
              aviso={`Apaga a turma${t.antigas ? ` e ${t.antigas} ${t.antigas === 1 ? 'registro' : 'registros'} do histórico de matrículas dos alunos que passaram por ela` : ''}. Não dá para desfazer.`} />}</aside></div>
      </div></>
  )
}
