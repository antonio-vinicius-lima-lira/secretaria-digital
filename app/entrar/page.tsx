import Link from 'next/link'
import { Campo } from '../../components/Campo.tsx'
import { Formulario } from '../../components/Formulario.tsx'
import { app, SENHA_EXEMPLO } from '../../lib/config.ts'

export const metadata = { title: 'Entrar' }
export const dynamic = 'force-dynamic'

export default function Entrar() {
  const exemplo = !process.env.DATABASE_URL || process.env.DEMO === '1'
  return (
    <main className="porta">
      <Link href="/" className="marca">{app.nome}</Link>
      <h1>Entrar</h1>
      <Formulario url="/api/entrar" botao="Entrar" irPara="/painel" sucesso="Abrindo…">
        <Campo rotulo="E-mail" name="email" type="email" autoComplete="username" />
        <Campo rotulo="Senha" name="senha" type="password" autoComplete="current-password" />
      </Formulario>
      {exemplo && (
        <section className="exemplo">
          <h2>Contas de teste, com dados fictícios</h2>
          <ul>{app.exemplo.map((c) => <li key={c.email}><span>{c.rotulo}</span> <code>{c.email}</code></li>)}</ul>
          <p>Senha de todas: <code>{SENHA_EXEMPLO}</code></p>
        </section>
      )}
      <p>Sua escola ainda não usa? <Link href="/cadastro">Criar conta da escola</Link></p>
    </main>
  )
}
