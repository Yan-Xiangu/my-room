// 昼と夜の場面が共に使う道具
import type * as T from 'three'
import type { Place } from '../layout'
import type { dread } from '../night/dread'
import type { Hunter } from '../night/hunter'
import type { House } from '../night/night'
import type { Page } from '../night/page'
import type { prints } from '../night/prints'
import type { Thing } from '../night/thing'
import type lines from '../night/lines.json'
import type { Diary } from './memory'

export type Wait = () => boolean
export type Act = Generator<Wait, void, void>
export type End = 'right' | 'wrong' | 'none' | 'taken'
export type Phase = 'day' | 'dusk' | 'door' | 'chase' | 'over'
export type Said = keyof typeof lines
export type Kit = {
  h: House, ui: Page, noise: ReturnType<typeof dread>, diary: Diary
  // 支度が済んでから使える物
  it: Thing, foe: Hunter, lab: ReturnType<typeof prints>
  eye: T.Vector3, ahead: T.Vector3, readonly place: Place, readonly clock: number
  phase: Phase, minutes: number, pace: number, mains: number, quake: number, view: { eye: T.Vector3, yaw: number, pitch: number, fov?: number } | null
  // 廊下へ出られない間は true
  indoors: boolean
  run(act: Act): void, clear(): void, pause(s: number): Wait, random(): number
  near(p: T.Vector3, far: number, dot?: number): boolean
  drop(s: number): void, flicker(times: number): void
  // 録音の無い台詞に添える、短い声
  murmur(at: T.Vector3, muffled?: number): void
  says(key: Said, at: T.Vector3 | null, how?: { rate?: number, gain?: number, muffled?: number, cut?: number, quiet?: boolean }): void
  finish(kind: End): Act
}
