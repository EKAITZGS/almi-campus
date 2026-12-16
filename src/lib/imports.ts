// Importación de horarios y calendarios. Todo lo importado entra como borrador:
// administración revisa y publica. Lo dudoso se marca, nunca se adivina en silencio.
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import ExcelJS from 'exceljs'
import { z } from 'zod'

export type Subject = { id: string; code: string; name: string }
export type DraftSlot = {
  weekday: number
  starts_at: string
  ends_at: string
  subject_id: string | null
  room: string | null
  confidence: number
  needs_review: boolean
  raw: string
}

const DAYS: Record<string, number> = { L: 1, LUNES: 1, M: 2, MARTES: 2, X: 3, MIERCOLES: 3, 'MIÉRCOLES': 3, J: 4, JUEVES: 4, V: 5, VIERNES: 5 }
const REVIEW_BELOW = 0.8

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toUpperCase()

/** Busca la asignatura por código o por nombre. Sin coincidencia clara: null. */
export function matchSubject(text: string, subjects: Subject[]): Subject | null {
  const n = norm(text)
  if (!n) return null
  return subjects.find((s) => norm(s.code) === n) ?? subjects.find((s) => norm(s.name) === n) ?? null
}

function toSlot(weekday: number, starts: string, ends: string, cell: string, subjects: Subject[], confidence = 1): DraftSlot | null {
  const raw = cell.trim()
  if (!raw || /^recreo$/i.test(raw)) return null
  // "PRO 2.4" o "Programación (2.4)": el aula es el último fragmento con dígitos.
  const m = raw.match(/^(.*?)[\s(]+([A-Za-z]*\s?\d[\w.]*)\)?$/)
  const subjectText = m ? m[1] : raw
  const room = m ? m[2].trim() : null
  const subject = matchSubject(subjectText, subjects)
  return {
    weekday, starts_at: starts, ends_at: ends, subject_id: subject?.id ?? null, room, raw,
    confidence, needs_review: !subject || confidence < REVIEW_BELOW,
  }
}

const TIME = /(\d{1,2})[:.](\d{2})\s*[-–]\s*(\d{1,2})[:.](\d{2})/
const hhmm = (h: string, m: string) => `${h.padStart(2, '0')}:${m}`

/**
 * Plantilla Excel: primera fila "Hora | L | M | X | J | V";
 * primera columna "08:00-08:55"; cada celda "PRO 2.4".
 */
export async function parseTimetableExcel(buffer: ArrayBuffer, subjects: Subject[]): Promise<DraftSlot[]> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(buffer)
  const ws = wb.worksheets[0]
  if (!ws) throw new Error('El Excel no tiene hojas')
  const header = (ws.getRow(1).values as unknown[]).map((v) => norm(String(v ?? '')))
  const dayCols = header.map((h, i) => [i, DAYS[h]] as const).filter(([, d]) => d)
  if (dayCols.length === 0) throw new Error('No encuentro los días (L, M, X, J, V) en la primera fila')
  const slots: DraftSlot[] = []
  ws.eachRow((row, n) => {
    if (n === 1) return
    const t = String(row.getCell(1).text ?? '').match(TIME)
    if (!t) return
    for (const [col, day] of dayCols) {
      const s = toSlot(day, hhmm(t[1], t[2]), hhmm(t[3], t[4]), row.getCell(col).text ?? '', subjects)
      if (s) slots.push(s)
    }
  })
  return slots
}

// ───────── Lectura con Claude (foto o PDF) ─────────

const TimetableSchema = z.object({
  slots: z.array(z.object({
    weekday: z.number().int().min(1).max(5).describe('1 = lunes … 5 = viernes'),
    starts_at: z.string().describe('HH:MM'),
    ends_at: z.string().describe('HH:MM'),
    cell_text: z.string().describe('Texto de la celda tal como aparece, sin el aula'),
    room: z.string().nullable(),
    confidence: z.number().min(0).max(1).describe('Seguridad de la lectura de esta celda'),
  })),
})

const CalendarSchema = z.object({
  events: z.array(z.object({
    starts_on: z.string().describe('YYYY-MM-DD'),
    ends_on: z.string().describe('YYYY-MM-DD; igual que starts_on si es un día'),
    title: z.string(),
    kind: z.enum(['lectivo', 'festivo', 'no_lectivo', 'vacaciones', 'evaluacion', 'aviso']),
    confidence: z.number().min(0).max(1),
  })),
})

type FileInput = { data: string; mediaType: string }

function documentBlock(file: FileInput): Anthropic.ContentBlockParam {
  if (file.mediaType === 'application/pdf') {
    return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: file.data } }
  }
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.mediaType)) {
    throw new Error('Formato no admitido: sube un PDF o una imagen (PNG, JPG, WEBP)')
  }
  return { type: 'image', source: { type: 'base64', media_type: file.mediaType as 'image/png', data: file.data } }
}

async function extract<T extends z.ZodType>(file: FileInput, schema: T, instructions: string): Promise<z.infer<T>> {
  const client = new Anthropic()
  const response = await client.messages.parse({
    model: 'claude-opus-5-5',
    max_tokens: 16000,
    output_config: { effort: 'high', format: zodOutputFormat(schema) },
    messages: [{ role: 'user', content: [documentBlock(file), { type: 'text', text: instructions }] }],
  })
  if (response.stop_reason === 'refusal') throw new Error('No se pudo leer el documento')
  if (!response.parsed_output) throw new Error('La lectura no devolvió datos válidos')
  return response.parsed_output as z.infer<T>
}

export async function readTimetableWithAI(file: FileInput, subjects: Subject[]): Promise<DraftSlot[]> {
  const list = subjects.map((s) => `${s.code} = ${s.name}`).join('\n')
  const out = await extract(file, TimetableSchema,
    `Es el horario semanal de un grupo de un centro de FP. Devuelve una entrada por cada celda con clase (no los recreos).
Asignaturas posibles:\n${list}\n
Copia el texto de la celda tal cual; no inventes asignaturas ni aulas. Si una celda se lee mal o es ambigua, baja "confidence".`)
  return out.slots
    .map((s) => toSlot(s.weekday, s.starts_at, s.ends_at, s.cell_text + (s.room ? ` ${s.room}` : ''), subjects, s.confidence))
    .filter((s): s is DraftSlot => s !== null)
}

export type DraftEvent = z.infer<typeof CalendarSchema>['events'][number] & { needs_review: boolean }

export async function readCalendarWithAI(file: FileInput, yearName: string): Promise<DraftEvent[]> {
  const out = await extract(file, CalendarSchema,
    `Es el calendario escolar del curso ${yearName} de un centro de Bilbao. Extrae cada fecha señalada: inicio y fin de curso, festivos, días no lectivos, vacaciones y fechas de evaluación.
No inventes fechas. Si una fecha o su significado no se lee bien, baja "confidence".`)
  return out.events.map((e) => ({ ...e, needs_review: e.confidence < REVIEW_BELOW || !/^\d{4}-\d{2}-\d{2}$/.test(e.starts_on) }))
}
