import 'server-only'
import { db } from './supabase'

export type ClassRow = { id: string; group: string; subject: string; code: string }

/** Asignaturas-grupo que ve el usuario (RLS decide cuáles: las que imparte o cursa). */
export async function myClasses(filter?: { teacherId?: string }): Promise<ClassRow[]> {
  let q = (await db()).from('group_subjects').select('id, teacher_id, group:groups(name), subject:subjects(code, name)')
  if (filter?.teacherId) q = q.eq('teacher_id', filter.teacherId)
  const { data } = await q
  return (data ?? []).map((g) => {
    const s = g.subject as unknown as { code: string; name: string }
    return { id: g.id, group: (g.group as unknown as { name: string }).name, subject: s.name, code: s.code }
  }).sort((a, b) => a.group.localeCompare(b.group) || a.subject.localeCompare(b.subject))
}

export type Slot = { id: string; weekday: number; starts_at: string; ends_at: string; room: string | null; group_subject_id: string }

/** Clases de horarios publicados para esas asignaturas-grupo. */
export async function publishedSlots(gsIds: string[]): Promise<Slot[]> {
  if (!gsIds.length) return []
  const { data } = await (await db()).from('timetable_slots')
    .select('id, weekday, starts_at, ends_at, room, group_subject_id, version:timetable_versions!inner(status)')
    .in('group_subject_id', gsIds).eq('version.status', 'publicado').order('starts_at')
  return (data ?? []) as unknown as Slot[]
}
