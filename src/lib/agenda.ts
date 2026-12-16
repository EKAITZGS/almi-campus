import 'server-only'
import { db } from './supabase'

export type AgendaItem = { id: string; date: string; end?: string; kind: string; title: string; detail: string; chip: string }

/** Exámenes, entregas, tareas y fechas del centro que el usuario puede ver (RLS filtra), entre dos fechas ISO. */
export async function agenda(from: string, to: string, classNames: Map<string, string>): Promise<AgendaItem[]> {
  const supabase = await db()
  const [{ data: events }, { data: tasks }, { data: inst }] = await Promise.all([
    supabase.from('academic_events').select('id, kind, title, starts_at, room, group_subject_id').gte('starts_at', from).lt('starts_at', to),
    supabase.from('tasks').select('id, title, due_at, group_subject_id').gte('due_at', from).lt('due_at', to),
    supabase.from('institutional_events').select('id, kind, title, starts_on, ends_on').eq('status', 'publicado').lte('starts_on', to.slice(0, 10)).gte('ends_on', from.slice(0, 10)),
  ])
  return [
    ...(events ?? []).map((e) => ({ id: e.id, date: e.starts_at, kind: e.kind, title: e.title, chip: e.kind, detail: [classNames.get(e.group_subject_id), e.room && `Aula ${e.room}`].filter(Boolean).join(' · ') })),
    ...(tasks ?? []).map((t) => ({ id: t.id, date: t.due_at, kind: 'entrega', title: `Entrega: ${t.title}`, chip: 'entrega', detail: classNames.get(t.group_subject_id) ?? '' })),
    ...(inst ?? []).map((i) => ({ id: i.id, date: `${i.starts_on}T00:00:00`, end: i.ends_on, kind: i.kind, title: i.title, chip: 'centro', detail: 'Centro' })),
  ].sort((a, b) => a.date.localeCompare(b.date))
}
