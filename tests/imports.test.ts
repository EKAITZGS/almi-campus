import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { matchSubject, parseTimetableExcel, type Subject } from '../src/lib/imports'

const subjects: Subject[] = [
  { id: 'pro', code: 'PRO', name: 'Programación' },
  { id: 'bd', code: 'BD', name: 'Bases de datos' },
]

async function workbook(rows: string[][]) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Horario')
  for (const r of rows) ws.addRow(r)
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer
}

describe('importar horario desde Excel', () => {
  it('lee horas, días, asignaturas y aulas', async () => {
    const buf = await workbook([
      ['Hora', 'L', 'M', 'X', 'J', 'V'],
      ['08:00-08:55', 'PRO 2.4', 'BD Lab 1', '', 'Programación (2.1)', ''],
      ['10:45-11:15', 'Recreo', 'Recreo', 'Recreo', 'Recreo', 'Recreo'],
    ])
    const slots = await parseTimetableExcel(buf, subjects)
    expect(slots).toEqual([
      expect.objectContaining({ weekday: 1, starts_at: '08:00', ends_at: '08:55', subject_id: 'pro', room: '2.4', needs_review: false }),
      expect.objectContaining({ weekday: 2, subject_id: 'bd', room: 'Lab 1', needs_review: false }),
      expect.objectContaining({ weekday: 4, subject_id: 'pro', room: '2.1', needs_review: false }),
    ])
  })
  it('marca para revisar lo que no reconoce, sin inventar', async () => {
    const buf = await workbook([['Hora', 'L'], ['9:50 - 10:45', 'XYZ 3.1']])
    const [slot] = await parseTimetableExcel(buf, subjects)
    expect(slot).toMatchObject({ starts_at: '09:50', subject_id: null, needs_review: true, raw: 'XYZ 3.1' })
  })
  it('rechaza un Excel sin fila de días', async () => {
    const buf = await workbook([['a', 'b']])
    await expect(parseTimetableExcel(buf, subjects)).rejects.toThrow(/días/)
  })
  it('compara sin tildes ni mayúsculas', () => {
    expect(matchSubject('programacion', subjects)?.id).toBe('pro')
    expect(matchSubject('', subjects)).toBeNull()
  })
})
