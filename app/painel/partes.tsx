import Link from 'next/link'
import { Apagar } from '../../components/Apagar.tsx'
import { data } from '../../components/Campo.tsx'
import { Acao } from '../../components/Formulario.tsx'
import { PROXIMA, SITUACOES, TIPOS, type Pedido, type Turma } from '../../lib/secretaria.ts'

export function Ocupacao({ turmas }: { turmas: Turma[] }) {
  return <ul className="ocupacao">{turmas.map((t) => {
    const livres = t.vagas - t.ocupadas
    return <li key={t.id}><div><strong><Link href={`/painel/turmas/${t.id}`}>{t.nome} · {t.curso}</Link></strong><small>{t.turno}, {t.ano}</small></div>
      <meter min={0} max={t.vagas} value={t.ocupadas} aria-label={`${t.ocupadas} de ${t.vagas} vagas ocupadas`} />
      <span>{t.ocupadas} de {t.vagas}</span><span className={`etiqueta ${livres ? '' : 'ruim'}`}>{livres ? `${livres} ${livres === 1 ? 'livre' : 'livres'}` : 'Lotada'}</span></li>
  })}</ul>
}

const PASSO = { preparo: 'Começar', pronto: 'Marcar como pronto', entregue: 'Entregar' }
export function Pedidos({ pedidos, comAluno = true }: { pedidos: Pedido[]; comAluno?: boolean }) {
  if (!pedidos.length) return <p className="vazio">Nenhum documento {comAluno ? 'na fila' : 'pedido'}.</p>
  return <ul className="lista">{pedidos.map((p) => {
    const proxima = PROXIMA[p.situacao] as keyof typeof PASSO | null
    return <li key={p.id}><div>{TIPOS[p.tipo]}{comAluno && <>, <Link href={`/painel/alunos/${p.alunoId}`}>{p.aluno}</Link></>}<br /><small>Protocolo <code>{p.protocolo}</code>, {data(p.criado_em)}</small></div>
      <span className={`etiqueta ${p.situacao === 'pronto' || p.situacao === 'entregue' ? 'boa' : ''}`}>{SITUACOES[p.situacao]}</span>
      {proxima && <Acao url={`/api/pedidos/${p.id}`} metodo="PATCH" dados={{ de: p.situacao }}>{PASSO[proxima]}</Acao>}
      {!comAluno && p.situacao !== 'aberto' && <Acao url={`/api/pedidos/${p.id}`} metodo="PATCH" dados={{ de: p.situacao, voltar: true }}>Voltar um passo</Acao>}
      {!comAluno && proxima && <Apagar url={`/api/pedidos/${p.id}`} botao="Apagar" nome={`${TIPOS[p.tipo]}, ${p.protocolo}`} aviso="Apaga o pedido. O protocolo deixa de funcionar na consulta da família." />}</li>
  })}</ul>
}
