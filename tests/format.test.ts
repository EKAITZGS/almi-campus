import { describe, expect, it } from 'vitest'
import { madridToISO } from '../src/lib/format'
import { passwordProblem } from '../src/lib/password'

describe('fechas de Bilbao', () => {
  it('convierte la hora local a UTC en invierno y en verano', () => {
    expect(madridToISO('2026-12-20T23:59')).toBe('2026-12-20T22:59:00.000Z')
    expect(madridToISO('2027-06-10T09:00')).toBe('2027-06-10T07:00:00.000Z')
    expect(madridToISO('')).toBeNull()
  })
})

describe('contraseñas', () => {
  it('rechaza cortas, distintas y obvias', () => {
    expect(passwordProblem('corta', 'corta')).toMatch(/10/)
    expect(passwordProblem('una frase larga', 'otra frase larga')).toMatch(/coinciden/)
    expect(passwordProblem('Almi123456', 'Almi123456')).toMatch(/fácil/)
    expect(passwordProblem('mi gato come pipas', 'mi gato come pipas')).toBeNull()
  })
})
