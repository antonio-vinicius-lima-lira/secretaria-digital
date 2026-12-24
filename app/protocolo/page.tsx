import Link from 'next/link'
import { data } from '../../components/Campo.tsx'
import { consultarProtocolo, SITUACOES, TIPOS, type Situacao } from '../../lib/secretaria.ts'

export const metadata = { title: 'Protocolo', robots: { index: false } }

export default async function Protocolo({ searchParams }: { searchParams: Promise<{ codigo?: string }> }) {
  const { codigo } = await searchParams
  const p = codigo ? await consultarProtocolo(String(codigo)) : null
  return (
    <main className="porta">
      <Link href="/" className="marca">Secretaria Digital</Link>
      <h1>{p ? TIPOS[p.tipo] : 'Protocolo'}</h1>
      {p ? <><p>{p.escola}</p><ol className="passos">{(Object.keys(SITUACOES) as Situacao[]).map((x) => {
        const feito = p.eventos.find((e) => e.situacao === x)
        return <li key={x} className={feito ? 'feito' : ''} aria-current={p.situacao === x ? 'step' : undefined}>{SITUACOES[x]}{feito && <small> {data(feito.em)}</small>}</li>
      })}</ol></> : codigo && <p className="erro">Não achamos esse protocolo. Confira as letras e os números.</p>}
      <form className="form"><label className="campo"><span>Número do protocolo</span><input name="codigo" required defaultValue={codigo} autoComplete="off" /></label><button>Consultar</button></form>
    </main>
  )
}
