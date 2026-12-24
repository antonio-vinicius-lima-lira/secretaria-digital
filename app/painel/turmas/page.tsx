import { Campo } from '../../../components/Campo.tsx'
import { Formulario } from '../../../components/Formulario.tsx'
import { listarTurmas, TURNOS } from '../../../lib/secretaria.ts'
import { exigir } from '../../../lib/web.ts'
import { Ocupacao } from '../partes.tsx'

export const metadata = { title: 'Turmas' }

export default async function Turmas() {
  const s = await exigir()
  const turmas = await listarTurmas(s)
  return (
    <><h1>Turmas</h1><div className="colunas">
      <section>{turmas.length ? <Ocupacao turmas={turmas} /> : <p className="vazio">Nenhuma turma ainda.</p>}</section>
      <aside><h2>Nova turma</h2><Formulario url="/api/turmas" botao="Criar turma" sucesso="Turma criada">
        <Campo rotulo="Turma" name="nome" placeholder="1º ano A" /><Campo rotulo="Curso" name="curso" />
        <Campo rotulo="Turno"><select name="turno">{TURNOS.map((t) => <option key={t}>{t}</option>)}</select></Campo>
        <Campo rotulo="Ano letivo" name="ano" type="number" defaultValue={new Date().getFullYear()} /><Campo rotulo="Vagas" name="vagas" type="number" min={1} max={200} defaultValue={40} />
      </Formulario></aside></div></>
  )
}
