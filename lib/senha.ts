import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derivar = promisify(scrypt) as (senha: string, sal: Buffer, n: number) => Promise<Buffer>

export async function gerarHash(senha: string) {
  const sal = randomBytes(16)
  return `${sal.toString('hex')}:${(await derivar(senha, sal, 64)).toString('hex')}`
}

export async function conferirSenha(senha: string, guardado: string) {
  const [sal, hash] = guardado.split(':').map((p) => Buffer.from(p, 'hex'))
  return timingSafeEqual(await derivar(senha, sal, 64), hash)
}

export const novoToken = () => randomBytes(32).toString('base64url')
export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex')
