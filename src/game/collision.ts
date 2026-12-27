import type { Enemy, NoteName, Player, Particle, Vec2, Projectile, ScorePop } from './types'
import { INVINCIBLE_DURATION, DAMAGE_FLASH_DURATION, PARTICLE_COUNT_PER_KILL, PARTICLE_LIFE, SCORE_POP_LIFE } from './constants'
import { randomFloat } from '../utils/math'

/** 撃破パーティクルを放射状に生成 */
export function spawnKillParticles(pos: Vec2, color: string, particles: Particle[], count = PARTICLE_COUNT_PER_KILL): void {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + randomFloat(-0.3, 0.3)
    const speed = randomFloat(80, 220)
    particles.push({
      pos: { x: pos.x, y: pos.y },
      vel: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed },
      life: PARTICLE_LIFE,
      maxLife: PARTICLE_LIFE,
      color,
      size: randomFloat(3, 7),
    })
  }
}

/** 照準に最も近い「同じ音名の生存敵」を1体返す（なければ null） */
export function findSnipeTarget(note: NoteName, enemies: Enemy[], aim: Vec2): Enemy | null {
  let best: Enemy | null = null
  let bestDist = Infinity
  for (const e of enemies) {
    if (!e.alive || e.note !== note) continue
    const dx = e.pos.x - aim.x
    const dy = e.pos.y - aim.y
    const d = dx * dx + dy * dy
    if (d < bestDist) { bestDist = d; best = e }
  }
  return best
}

/** 狙撃弾を進め、着弾したら撃破エフェクト（パーティクル＋スコアポップ）を発火。着弾数を返す */
export function updateProjectiles(
  projectiles: Projectile[],
  particles: Particle[],
  scorePops: ScorePop[],
  dt: number,
): number {
  let impacts = 0
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i]
    p.progress += p.speed * dt
    if (p.progress >= 1) {
      spawnKillParticles(p.target, p.color, particles)
      scorePops.push({
        pos: { x: p.target.x, y: p.target.y - 10 },
        value: p.value,
        life: SCORE_POP_LIFE,
        maxLife: SCORE_POP_LIFE,
        color: p.color,
      })
      projectiles.splice(i, 1)
      impacts++
    } else {
      p.pos.x = p.from.x + (p.target.x - p.from.x) * p.progress
      p.pos.y = p.from.y + (p.target.y - p.from.y) * p.progress
    }
  }
  return impacts
}

/** スコアポップを更新（上に浮かせてフェードアウト） */
export function updateScorePops(scorePops: ScorePop[], dt: number): void {
  for (let i = scorePops.length - 1; i >= 0; i--) {
    const sp = scorePops[i]
    sp.pos.y -= 26 * dt
    sp.life -= dt
    if (sp.life <= 0) scorePops.splice(i, 1)
  }
}

export function checkEnemyPlayerCollision(
  enemies: Enemy[],
  player: Player,
  currentTime: number,
): Enemy[] {
  const escaped: Enemy[] = []

  for (const e of enemies) {
    if (!e.alive) continue
    const dx = e.pos.x - player.pos.x
    const dy = e.pos.y - player.pos.y
    const dist = Math.sqrt(dx * dx + dy * dy)
    if (dist < e.radius + 20) { // 20 = player radius
      e.alive = false
      escaped.push(e)
      if (currentTime < player.invincibleUntil) continue
      player.hp--
      player.invincibleUntil = currentTime + INVINCIBLE_DURATION
      player.damageFlash = DAMAGE_FLASH_DURATION
    }
  }
  return escaped
}

export function updateParticles(particles: Particle[], dt: number): void {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]
    p.pos.x += p.vel.x * dt
    p.pos.y += p.vel.y * dt
    p.vel.x *= 0.95
    p.vel.y *= 0.95
    p.life -= dt
    if (p.life <= 0) {
      particles.splice(i, 1)
    }
  }
}
