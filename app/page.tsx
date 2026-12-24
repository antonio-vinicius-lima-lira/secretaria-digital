import Link from 'next/link'

export default function Inicio() {
  return (
    <main className="inicio">
      <header><span className="marca">Secretaria Digital</span><Link className="botao" href="/entrar">Entrar</Link></header>
      <section className="abre">
        <div><h1>Matrícula e documento sem fila no balcão</h1>
          <p>A escola controla vagas, alunos e pedidos em um só lugar. A família acompanha pelo número do protocolo.</p>
          <p><Link href="/cadastro">Criar conta da escola</Link>, grátis até 60 alunos.</p></div>
        <form action="/protocolo" className="ficha">
          <label htmlFor="codigo">Acompanhar um documento</label>
          <input id="codigo" name="codigo" required placeholder="ABCD-2345-EFGH" autoComplete="off" />
          <button>Consultar protocolo</button>
        </form>
      </section>
      <footer>Projeto de portfólio de Antônio Vinicius Lima Lira. Os dados de exemplo são fictícios.</footer>
    </main>
  )
}
