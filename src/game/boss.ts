import type { Boss, BossPanel, NoteName, ClefType, Vec2 } from './types'
import type { StageDef } from './stages'
import {
  CANVAS_BASE_WIDTH, BOSS_RADIUS, BOSS_Y, BOSS_SPEED_X, BOSS_ATTACK_INTERVAL,
} from './constants'
import { randomInt } from '../utils/math'

const BOSS_PANEL_SPACING = 72

/** ボスの要求パネルを生成（なるべく重複しない音名で） */
function pickPanels(count: number, notePool: NoteName[], clefs: ClefType[]): BossPanel[] {
  const panels: BossPanel[] = []
  const pool = [...notePool]
  for (let i = 0; i < count; i++) {
    let note: NoteName
    if (pool.length > 0) {
      const idx = randomInt(0, pool.length - 1)
      note = pool[idx]
      pool.splice(idx, 1)
    } else {
      note = notePool[randomInt(0, notePool.length - 1)]
    }
    const clef = clefs[randomInt(0, clefs.length - 1)]
    panels.push({ note, clef, alive: true })
  }
  return panels
}

/** ボス生成 */
export function createBoss(stage: StageDef): Boss {
  return {
    pos: { x: CANVAS_BASE_WIDTH / 2, y: BOSS_Y },
    vel: { x: BOSS_SPEED_X, y: 0 },
    radius: BOSS_RADIUS,
    hp: stage.bossHp,
    maxHp: stage.bossHp,
    phase: 0,
    panels: pickPanels(stage.bossPanelCount, stage.notePool, stage.clefs),
    patternTimer: 0,
    attackTimer: BOSS_ATTACK_INTERVAL,
    hitFlash: 0,
  }
}

/** ボスの移動（左右の正弦運動）。HPが減るほど速くなる */
export function moveBoss(boss: Boss, dt: number): void {
  boss.patternTimer += dt
  const speedFactor = 0.5 + (1 - boss.hp / boss.maxHp) * 0.6
  const halfWidth = (boss.panels.length - 1) * BOSS_PANEL_SPACING / 2 + 38
  const amp = CANVAS_BASE_WIDTH / 2 - Math.max(halfWidth, boss.radius + 40)
  boss.pos.x = CANVAS_BASE_WIDTH / 2 + Math.sin(boss.patternTimer * speedFactor) * amp
  if (boss.hitFlash > 0) boss.hitFlash -= dt
}

/** i番目のパネルの中心座標 */
export function bossPanelPos(boss: Boss, i: number): Vec2 {
  const n = boss.panels.length
  const totalW = (n - 1) * BOSS_PANEL_SPACING
  return {
    x: boss.pos.x - totalW / 2 + i * BOSS_PANEL_SPACING,
    y: boss.pos.y + boss.radius + 30,
  }
}

/** note に一致する生存パネルの index を返す（なければ -1） */
export function findBossPanel(note: NoteName, boss: Boss): number {
  for (let i = 0; i < boss.panels.length; i++) {
    if (boss.panels[i].alive && boss.panels[i].note === note) return i
  }
  return -1
}

/** パネル全滅で HP を1減らし、HPが残ればパネルを再生成。戻り値: HPが減ったか */
export function damageBossIfCleared(boss: Boss, stage: StageDef): boolean {
  if (boss.panels.some(p => p.alive)) return false
  boss.hp -= 1
  boss.hitFlash = 0.45
  boss.phase++
  if (boss.hp > 0) {
    boss.panels = pickPanels(stage.bossPanelCount, stage.notePool, stage.clefs)
  }
  return true
}
