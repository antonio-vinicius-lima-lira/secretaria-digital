import Link from 'next/link'
import { listarPedidos, listarTurmas, resumo } from '../../lib/secretaria.ts'
import { exigir } from '../../lib/web.ts'
import { Ocupacao, Pedidos } from './partes.tsx'

export const metadata = { title: 'Resumo' }

export default async function Painel() {
  const s = await exigir()
  const [r, turmas, pedidos] = await Promise.all([resumo(s), listarTurmas(s), listarPedidos(s)])
  return (
    <>
      <div className="cabeca"><h1>{s.escola}</h1><p>Plano {s.plano}: {r.alunos}{s.limite ? ` de ${s.limite}` : ''} alunos</p></div>
      <dl className="numeros">
        <div><dd>{r.matriculados}</dd><dt>Alunos com turma</dt></div><div><dd>{r.alunos - r.matriculados}</dd><dt>Alunos sem turma</dt></div>
        <div><dd>{r.vagas - r.matriculados}</dd><dt>Vagas livres</dt></div><div><dd>{r.pedidos}</dd><dt>Documentos na fila</dt></div></dl>
      <section className="pilha"><h2>Vagas por turma</h2>{turmas.length ? <Ocupacao turmas={turmas} /> : <p className="vazio">Comece criando a primeira <Link href="/painel/turmas">turma</Link>.</p>}</section>
      <section className="pilha"><h2>Documentos mais antigos na fila</h2><Pedidos pedidos={pedidos.slice(0, 5)} /></section>
    </>
  )
}
