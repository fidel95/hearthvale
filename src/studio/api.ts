import type { Design, DesignUse } from '../game/designs'

// Talking to the dev server's design folder (scripts/studioServer.ts): the
// Studio's Open, Save and Delete. Each call goes to /__studio/designs.

const BASE = '/__studio/designs'

// What the Open window lists about each saved design.
export interface DesignSummary {
  id: string
  name: string
  size: { x: number; z: number } | null
  use: DesignUse | null
  parts: number
}

// The server's answer, or its complaint as an error.
async function ask<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(BASE + path, init)
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error((body as { error?: string }).error ?? `The dev server said ${response.status}`)
  return body as T
}

export const listDesigns = () => ask<DesignSummary[]>('')

export const openDesign = (id: string) => ask<Design>(`/${encodeURIComponent(id)}`)

// Save into src/data/designs/<id>.json; resolves with where it went.
export async function saveDesign(design: Design): Promise<string> {
  const answer = await ask<{ saved: string }>(`/${encodeURIComponent(design.id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(design) })
  return answer.saved
}

export const deleteDesign = (id: string) => ask<unknown>(`/${encodeURIComponent(id)}`, { method: 'DELETE' })
