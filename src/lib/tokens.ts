import { createHash, randomBytes } from 'node:crypto'

/** Token de invitación: 32 bytes aleatorios. Solo se guarda su hash. */
export function newInvitationToken() {
  const token = randomBytes(32).toString('base64url')
  return { token, hash: sha256(token) }
}

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

export const INVITATION_DAYS = 7
