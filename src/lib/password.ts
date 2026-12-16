/** Devuelve el problema de la contraseña, o null si vale. */
export function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < 10) return 'La contraseña debe tener al menos 10 caracteres.'
  if (password !== confirm) return 'Las dos contraseñas no coinciden.'
  if (/^almi\d*$/i.test(password) || /^(.)\1+$/.test(password)) return 'Esa contraseña es demasiado fácil de adivinar.'
  return null
}
