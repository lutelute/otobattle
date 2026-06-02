import type { Enemy, EnemyShape, ClefType, NoteName } from './types'
import {
  CANVAS_BASE_WIDTH, CANVAS_BASE_HEIGHT,
  ENEMY_BASE_RADIUS, SPAWN_MARGIN,
  INVADER_SPEED_X, INVADER_DROP_STEP,
  INVADER_MARGIN, INVADER_ROW_START_Y,
} from './constants'
import { randomFloat, randomInt, normalize, scale } from '../utils/math'

let globalEnemyId = 0
export function resetEnemyId() { globalEnemyId = 0 }

const SHAPES: EnemyShape[] = ['square', 'diamond', 'circle', 'triangle', 'hexagon', 'cross']

function pickNote(pool: NoteName[]): NoteName { return pool[randomInt(0, pool.length - 1)] }
function pickClef(clefs: ClefType[]): ClefType { return clefs[randomInt(0, clefs.length - 1)] }

/** 四辺からスポーンし中央へ直進する通常敵 */
export function spawnEnemy(
  centerX: number,
  centerY: number,
  speed: number,
  notePool: NoteName[],
  clefs: ClefType[],
): Enemy {
  const side = randomInt(0, 3)
  let x: number, y: number

  switch (side) {
    case 0:
      x = randomFloat(0, CANVAS_BASE_WIDTH)
      y = -SPAWN_MARGIN
      break
    case 1:
      x = CANVAS_BASE_WIDTH + SPAWN_MARGIN
      y = randomFloat(0, CANVAS_BASE_HEIGHT)
      break
    case 2:
      x = randomFloat(0, CANVAS_BASE_WIDTH)
      y = CANVAS_BASE_HEIGHT + SPAWN_MARGIN
      break
    default:
      x = -SPAWN_MARGIN
      y = randomFloat(0, CANVAS_BASE_HEIGHT)
      break
  }

  const dir = normalize({ x: centerX - x, y: centerY - y })
  const vel = scale(dir, speed)
  const id = ++globalEnemyId

  return {
    id,
    pos: { x, y },
    vel,
    note: pickNote(notePool),
    clef: pickClef(clefs),
    radius: ENEMY_BASE_RADIUS,
    alive: true,
    spawnTime: performance.now() / 1000,
    hitFlash: 0,
    shape: SHAPES[id % SHAPES.length],
    enemyType: 'normal',
  }
}

/** 画面上部に横一列で出現するインベーダー隊列 */
export function spawnInvaderRow(notePool: NoteName[], clefs: ClefType[]): Enemy[] {
  const count = randomInt(3, 5)
  const spacing = (CANVAS_BASE_WIDTH - INVADER_MARGIN * 2) / (count + 1)
  const startY = INVADER_ROW_START_Y

  const enemies: Enemy[] = []
  for (let i = 0; i < count; i++) {
    const id = ++globalEnemyId
    enemies.push({
      id,
      pos: { x: INVADER_MARGIN + spacing * (i + 1), y: startY },
      vel: { x: INVADER_SPEED_X, y: 0 },
      note: pickNote(notePool),
      clef: pickClef(clefs),
      radius: ENEMY_BASE_RADIUS,
      alive: true,
      spawnTime: performance.now() / 1000,
      hitFlash: 0,
      shape: SHAPES[id % SHAPES.length],
      enemyType: 'invader',
      invaderState: {
        rowIndex: i,
        direction: 1,
        dropTarget: startY,
      },
    })
  }
  return enemies
}

/** 1ウェーブ分の敵を生成（インベーダー隊列＋通常敵を混在） */
export function spawnWaveEnemies(
  count: number,
  centerX: number,
  centerY: number,
  speed: number,
  notePool: NoteName[],
  clefs: ClefType[],
  invaderChance: number,
): Enemy[] {
  const enemies: Enemy[] = []

  if (Math.random() < invaderChance) {
    enemies.push(...spawnInvaderRow(notePool, clefs))
    const normalCount = Math.max(1, count - 1)
    for (let i = 0; i < normalCount; i++) {
      enemies.push(spawnEnemy(centerX, centerY, speed, notePool, clefs))
    }
  } else {
    for (let i = 0; i < count; i++) {
      enemies.push(spawnEnemy(centerX, centerY, speed, notePool, clefs))
    }
  }

  return enemies
}

/** 敵の移動。インベーダー隊列は連動して折り返し降下する */
export function moveEnemies(enemies: Enemy[], dt: number): void {
  // まず隊列内で端に到達したかチェック（予測位置で判定）
  let invaderNeedsDrop = false
  for (const e of enemies) {
    if (!e.alive || e.enemyType !== 'invader' || !e.invaderState) continue
    const nextX = e.pos.x + e.vel.x * dt
    if (nextX >= CANVAS_BASE_WIDTH - INVADER_MARGIN || nextX <= INVADER_MARGIN) {
      invaderNeedsDrop = true
      break
    }
  }

  for (const e of enemies) {
    if (!e.alive) continue
    if (e.hitFlash > 0) e.hitFlash -= dt

    if (e.enemyType === 'invader' && e.invaderState) {
      if (invaderNeedsDrop) {
        e.invaderState.direction = (e.invaderState.direction === 1 ? -1 : 1) as 1 | -1
        e.vel.x = INVADER_SPEED_X * e.invaderState.direction
        e.invaderState.dropTarget = e.pos.y + INVADER_DROP_STEP
        e.pos.y += INVADER_DROP_STEP
      } else {
        e.pos.x += e.vel.x * dt
        if (e.pos.x < INVADER_MARGIN) e.pos.x = INVADER_MARGIN
        else if (e.pos.x > CANVAS_BASE_WIDTH - INVADER_MARGIN) e.pos.x = CANVAS_BASE_WIDTH - INVADER_MARGIN
      }
    } else {
      e.pos.x += e.vel.x * dt
      e.pos.y += e.vel.y * dt
    }
  }
}
