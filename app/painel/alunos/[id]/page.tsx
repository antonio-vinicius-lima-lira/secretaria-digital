import Link from 'next/link'
import { Apagar } from '../../../../components/Apagar.tsx'
import { Campo, data } from '../../../../components/Campo.tsx'
import { Acao, Formulario } from '../../../../components/Formulario.tsx'
import { buscarAluno, historicoMatriculas, listarPedidos, listarTurmas, TIPOS } from '../../../../lib/secretaria.ts'
import { exigir, ou404 } from '../../../../lib/web.ts'
import { Pedidos } from '../../partes.tsx'

export const metadata = { title: 'Ficha do aluno' }

export default async function Ficha({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigir()
  const { id } = await params
  const a = await ou404(buscarAluno(s, id))
  const [historico, pedidos, turmas] = await Promise.all([historicoMatriculas(s, id), listarPedidos(s, id), listarTurmas(s)])
  const abertas = turmas.filter((t) => t.id !== a.turmaId && t.ocupadas < t.vagas)
  return (
    <><div><p><Link href="/painel/alunos">Alunos</Link></p><h1>{a.nome}</h1><p>Matrícula {a.numero}. {a.turma ?? 'Sem turma'}</p></div>
      <div className="colunas"><div>
        <h2>Dados</h2><div className="rolar"><table><tbody><tr><th>Nascimento</th><td>{data(a.nascimento)}</td></tr><tr><th>Responsável</th><td>{a.responsavel}</td></tr><tr><th>Contato</th><td>{a.contato}</td></tr></tbody></table></div>
        <details className="editar"><summary>Editar ou apagar cadastro</summary>
          <Formulario url={`/api/alunos/${id}`} metodo="PATCH" botao="Salvar"><Campo rotulo="Nome completo" name="nome" defaultValue={a.nome} /><Campo rotulo="Nascimento" name="nascimento" type="date" defaultValue={a.nascimento} />
            <Campo rotulo="Responsável" name="responsavel" defaultValue={a.responsavel} /><Campo rotulo="Contato do responsável" name="contato" type="tel" defaultValue={a.contato} /></Formulario>
          {pedidos.some((p) => p.situacao === 'entregue') ? <p>Este aluno já recebeu documento da escola, então o cadastro não pode ser apagado. Se ele saiu, cancele a matrícula.</p>
            : <Apagar url={`/api/alunos/${id}`} botao="Apagar cadastro" nome={a.nome} irPara="/painel/alunos" digitar={historico.length || pedidos.length ? 'APAGAR' : undefined}
              aviso={`Apaga ${new Intl.ListFormat('pt-BR').format(['o cadastro', ...historico.length ? ['o histórico de matrículas'] : [], ...pedidos.length ? [`${pedidos.length} ${pedidos.length === 1 ? 'pedido de documento' : 'pedidos de documento'}`] : []])}. Use só para cadastro errado ou repetido. Não dá para desfazer.`} />}</details>
        <h2>Documentos</h2><Pedidos pedidos={pedidos} comAluno={false} />
        <h2>Histórico de matrículas</h2>{historico.length ? <ul className="lista">{historico.map((m) => <li key={m.id}><div>{m.turma}<br /><small>Desde {data(m.inicio)}{m.fim && `, até ${data(m.fim)}`}</small></div><span className={`etiqueta ${m.situacao === 'ativa' ? 'boa' : ''}`}>{m.situacao}</span></li>)}</ul> : <p className="vazio">Ainda sem matrícula.</p>}
      </div><div>
        <aside><h2>{a.turmaId ? 'Trocar de turma' : 'Matricular'}</h2>
          {abertas.length ? <Formulario url={`/api/alunos/${id}/matricula`} metodo="PUT" botao={a.turmaId ? 'Trocar' : 'Matricular'} sucesso="Matrícula atualizada">
            <Campo rotulo="Turma com vaga"><select name="turma">{abertas.map((t) => <option key={t.id} value={t.id}>{t.nome} · {t.curso} ({t.vagas - t.ocupadas} livres)</option>)}</select></Campo></Formulario> : <p>Nenhuma outra turma com vaga.</p>}
          {a.turmaId && <Acao url={`/api/alunos/${id}/matricula`} metodo="DELETE">Cancelar matrícula</Acao>}</aside>
        <aside><h2>Pedir documento</h2><Formulario url={`/api/alunos/${id}/pedidos`} botao="Abrir pedido" sucesso="Pedido aberto. O protocolo está na lista.">
          <Campo rotulo="Documento"><select name="tipo">{Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo></Formulario></aside>
      </div></div></>
  )
}
