import { listarPedidos } from '../../../lib/secretaria.ts'
import { exigir } from '../../../lib/web.ts'
import { Pedidos } from '../partes.tsx'

export const metadata = { title: 'Documentos' }

export default async function Fila() {
  const s = await exigir()
  return <><h1>Documentos na fila</h1><p>Do mais antigo para o mais novo. Para abrir, corrigir ou apagar um pedido, entre na ficha do aluno.</p><Pedidos pedidos={await listarPedidos(s)} /></>
}
