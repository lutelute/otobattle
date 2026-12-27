import type { BossTrial, GameState, GameInput, DisplaySettings } from './types'
import {
  PLAYER_MAX_HP, CANVAS_BASE_WIDTH, CANVAS_BASE_HEIGHT,
  ENEMY_BASE_SPEED, ENEMIES_BASE_COUNT,
  WAVE_ANNOUNCE_DURATION, WAVE_INTERVAL, STAGE_CLEAR_DURATION,
  NOTE_ATTACK_DISPLAY_DURATION, COMBO_TIMEOUT,
  COLORS, PROJECTILE_SPEED, SHAKE_ON_KILL, SHAKE_ON_DAMAGE, SHAKE_DECAY,
  BOSS_INTRO_DURATION, BOSS_ATTACK_INTERVAL,
} from './constants'
import { spawnWaveEnemies, spawnEnemy, moveEnemies, resetEnemyId } from './enemies'
import { getStage, STAGES } from './stages'
import { createBoss, moveBoss, findBossPanel, bossPanelPos, damageBossIfCleared } from './boss'
import { findSnipeTarget, spawnKillParticles, checkEnemyPlayerCollision, updateParticles, updateProjectiles, updateScorePops } from './collision'

export function trialStars(state: GameState): number {
  if (!state.trial || state.phase !== 'trialClear') return 0
  return 1 + Number(state.player.hp === state.player.maxHp) + Number(state.misses === 0)
}

export function createInitialState(settings?: Partial<DisplaySettings>, trial?: BossTrial): GameState {
  resetEnemyId()
  return {
    player: {
      pos: { x: CANVAS_BASE_WIDTH / 2, y: CANVAS_BASE_HEIGHT / 2 },
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      invincibleUntil: 0,
      damageFlash: 0,
    },
    enemies: [],
    particles: [],
    beams: [],
    hits: 0, misses: 0, peakCombo: 0, escaped: [],
    score: 0,
    wave: 1,
    waveTimer: WAVE_INTERVAL,
    enemiesPerWave: ENEMIES_BASE_COUNT,
    enemySpeed: ENEMY_BASE_SPEED,
    nextEnemyId: 0,
    phase: trial ? 'bossIntro' : 'waveAnnounce',
    waveAnnounceTimer: trial ? BOSS_INTRO_DURATION : WAVE_ANNOUNCE_DURATION,
    time: 0,
    lastNoteAttack: null,
    noteAttackTimer: 0,
    combo: 0,
    lastAttackTime: 0,
    aim: { x: CANVAS_BASE_WIDTH / 2, y: CANVAS_BASE_HEIGHT / 2 - 120 },
    trial,
    stage: trial?.rush ? 1 : trial?.stage ?? 1,
    stageWave: 1,
    bossActive: false,
    boss: null,
    projectiles: [],
    scorePops: [],
    screenShake: 0,
    stageClearTimer: 0,
    settings: { showSolfege: true, theme: 'dark', instrument: 'piano', ...settings },
  }
}

export function updateGame(state: GameState, dt: number, input: GameInput): void {
  if (state.phase !== 'playing') input.pending.length = 0
  if (state.phase === 'gameover' || state.phase === 'title' || state.phase === 'trialClear') return
  // 開始予告と結果演出はそのまま。戦闘中だけゲーム内の時計を遅くする。
  if (state.phase === 'playing' && state.trial) dt *= state.trial.speed
  if (state.time - state.lastAttackTime >= COMBO_TIMEOUT) state.combo = 0
  if (state.noteAttackTimer <= 0) state.lastNoteAttack = null

  state.time += dt

  // ── ウェーブ告知フェーズ ──
  if (state.phase === 'waveAnnounce') {
    state.waveAnnounceTimer -= dt
    if (state.waveAnnounceTimer <= 0) {
      state.phase = 'playing'
      // このステージの設定で敵を生成
      const stageDef = getStage(state.stage)
      state.enemySpeed = stageDef.enemySpeed
      state.enemiesPerWave = stageDef.enemiesPerWave
      const cx = CANVAS_BASE_WIDTH / 2
      const cy = CANVAS_BASE_HEIGHT / 2
      const newEnemies = spawnWaveEnemies(
        stageDef.enemiesPerWave, cx, cy, stageDef.enemySpeed,
        stageDef.notePool, stageDef.clefs, stageDef.invaderChance,
      )
      state.enemies.push(...newEnemies)
    }
    // 告知中もエフェクトは進める
    updateParticles(state.particles, dt)
    updateProjectiles(state.projectiles, state.particles, state.scorePops, dt)
    updateScorePops(state.scorePops, dt)
    if (state.noteAttackTimer > 0) state.noteAttackTimer -= dt
    return
  }

  // ── ステージクリア演出フェーズ ──
  if (state.phase === 'stageClear') {
    state.stageClearTimer -= dt
    updateParticles(state.particles, dt)
    updateProjectiles(state.projectiles, state.particles, state.scorePops, dt)
    updateScorePops(state.scorePops, dt)
    if (state.screenShake > 0) {
      state.screenShake *= Math.exp(-SHAKE_DECAY * dt)
      if (state.screenShake < 0.002) state.screenShake = 0
    }
    if (state.stageClearTimer <= 0) {
      if (state.trial) {
        if (state.trial.rush && state.stage < STAGES.length) {
          // HP・命中率・逃した音は通しで記録する。挑戦の開始地点は変えない。
          state.stage++
          state.phase = 'bossIntro'
          state.waveAnnounceTimer = BOSS_INTRO_DURATION
          state.combo = 0
          state.player.damageFlash = 0
          return
        }
        state.phase = 'trialClear'
        return
      }
      state.stage++
      state.stageWave = 1
      state.wave++
      state.phase = 'waveAnnounce'
      state.waveAnnounceTimer = WAVE_ANNOUNCE_DURATION
    }
    return
  }

  // ── ボス登場フェーズ ──
  if (state.phase === 'bossIntro') {
    state.waveAnnounceTimer -= dt
    if (state.waveAnnounceTimer <= 0) {
      state.boss = createBoss(getStage(state.stage))
      state.bossActive = true
      state.phase = 'playing'
    }
    updateParticles(state.particles, dt)
    updateProjectiles(state.projectiles, state.particles, state.scorePops, dt)
    updateScorePops(state.scorePops, dt)
    if (state.noteAttackTimer > 0) state.noteAttackTimer -= dt
    return
  }

  // ── 音名入力 → 照準に最も近い「同音名の敵 or ボスパネル」を狙撃 ──
  const note = input.pending.shift()
  if (note) {
    state.lastNoteAttack = note
    state.noteAttackTimer = NOTE_ATTACK_DISPLAY_DURATION
    const noteColor = COLORS.noteColors[note]
    const aim = state.aim

    // 通常敵の候補（照準最寄り）
    const enemyTarget = findSnipeTarget(note, state.enemies, aim)
    const dEnemy = enemyTarget
      ? (enemyTarget.pos.x - aim.x) ** 2 + (enemyTarget.pos.y - aim.y) ** 2
      : Infinity

    // ボスパネルの候補
    let bossPanelIdx = -1
    let bossPanelP: { x: number; y: number } | null = null
    let dBoss = Infinity
    if (state.bossActive && state.boss) {
      bossPanelIdx = findBossPanel(note, state.boss)
      if (bossPanelIdx >= 0) {
        bossPanelP = bossPanelPos(state.boss, bossPanelIdx)
        dBoss = (bossPanelP.x - aim.x) ** 2 + (bossPanelP.y - aim.y) ** 2
      }
    }

    // 狙撃弾＋コンボ＋スコアの共通処理
    const fire = (tx: number, ty: number, baseValue: number) => {
      if (state.time - state.lastAttackTime < COMBO_TIMEOUT) state.combo += 1
      else state.combo = 1
      state.lastAttackTime = state.time
      state.hits++
      state.peakCombo = Math.max(state.combo, state.peakCombo)
      const mult = Math.max(1, Math.floor(state.combo / 3))
      const value = baseValue * mult
      state.score += value
      state.projectiles.push({
        from: { x: state.player.pos.x, y: state.player.pos.y },
        pos: { x: state.player.pos.x, y: state.player.pos.y },
        target: { x: tx, y: ty },
        targetId: -1,
        color: noteColor,
        progress: 0,
        speed: PROJECTILE_SPEED,
        value,
      })
    }

    if (bossPanelIdx >= 0 && bossPanelP && state.boss && dBoss <= dEnemy) {
      // ボスパネルを破壊
      state.boss.panels[bossPanelIdx].alive = false
      fire(bossPanelP.x, bossPanelP.y, 150)
      const damaged = damageBossIfCleared(state.boss, getStage(state.stage))
      if (damaged && state.boss.hp <= 0) {
        // ボス撃破
        spawnKillParticles(state.boss.pos, noteColor, state.particles, 28)
        state.score += 2000
        state.screenShake = Math.min(1.5, state.screenShake + 0.9)
        // 撃破した瞬間に残敵と衝突してクリアが取り消されないようにする。
        state.enemies = []
        state.bossActive = false
        state.boss = null
        state.phase = 'stageClear'
        state.stageClearTimer = STAGE_CLEAR_DURATION
      } else if (damaged) {
        state.screenShake = Math.min(1.3, state.screenShake + 0.5)
      }
    } else if (enemyTarget) {
      // 通常敵を狙撃
      enemyTarget.alive = false
      fire(enemyTarget.pos.x, enemyTarget.pos.y, 100)
    } else if (state.enemies.length || state.bossActive) {
      state.misses++
    }
  }

  if (state.noteAttackTimer > 0) state.noteAttackTimer -= dt

  // Move enemies
  moveEnemies(state.enemies, dt)

  // ボス更新（移動＋手下の放出）
  if (state.bossActive && state.boss) {
    moveBoss(state.boss, dt)
    state.boss.attackTimer -= dt
    if (state.boss.attackTimer <= 0) {
      state.boss.attackTimer = BOSS_ATTACK_INTERVAL
      const sd = getStage(state.stage)
      state.enemies.push(
        spawnEnemy(CANVAS_BASE_WIDTH / 2, CANVAS_BASE_HEIGHT / 2, sd.enemySpeed, sd.notePool, sd.clefs),
      )
    }
  }

  // Check collisions（HP変化で被弾シェイクを発火）
  const hpBefore = state.player.hp
  const escaped = checkEnemyPlayerCollision(state.enemies, state.player, state.time)

  // インベーダーが画面最下段に到達したらダメージ＆消滅
  for (const e of state.enemies) {
    if (!e.alive || e.enemyType !== 'invader') continue
    if (e.pos.y >= CANVAS_BASE_HEIGHT - 20) {
      e.alive = false
      escaped.push(e)
      if (state.time >= state.player.invincibleUntil) {
        state.player.hp--
        state.player.invincibleUntil = state.time + 1.5
        state.player.damageFlash = 0.3
      }
    }
  }
  for (const { note, clef } of escaped) {
    if (!state.escaped.some(e => e.note === note && e.clef === clef)) state.escaped.push({ note, clef })
  }
  if (state.player.hp < hpBefore) {
    state.screenShake = Math.min(1.3, state.screenShake + SHAKE_ON_DAMAGE)
  }

  // Update damage flash
  if (state.player.damageFlash > 0) {
    state.player.damageFlash -= dt
  }

  // Remove dead enemies
  state.enemies = state.enemies.filter(e => e.alive)

  // Update particles
  updateParticles(state.particles, dt)

  // 狙撃弾・スコアポップ・画面シェイク
  const impacts = updateProjectiles(state.projectiles, state.particles, state.scorePops, dt)
  if (impacts > 0) state.screenShake = Math.min(1.3, state.screenShake + SHAKE_ON_KILL * impacts)
  updateScorePops(state.scorePops, dt)
  if (state.screenShake > 0) {
    state.screenShake *= Math.exp(-SHAKE_DECAY * dt)
    if (state.screenShake < 0.002) state.screenShake = 0
  }

  // Update beams（旧演出。現状未使用だが互換のため残す）
  for (let i = state.beams.length - 1; i >= 0; i--) {
    state.beams[i].life -= dt
    if (state.beams[i].life <= 0) state.beams.splice(i, 1)
  }

  // Check game over
  if (state.player.hp <= 0) {
    state.phase = 'gameover'
    return
  }

  // ── ステージ／ウェーブ進行（ボス戦中は進めない）──
  if (!state.bossActive && state.enemies.length === 0 && state.projectiles.length === 0) {
    const stageDef = getStage(state.stage)
    state.waveTimer -= dt
    if (state.waveTimer <= 0) {
      state.waveTimer = WAVE_INTERVAL
      if (state.stageWave < stageDef.wavesPerStage) {
        // 次のウェーブへ
        state.stageWave++
        state.wave++
        state.phase = 'waveAnnounce'
        state.waveAnnounceTimer = WAVE_ANNOUNCE_DURATION
      } else {
        // 全ウェーブ討伐 → ボス登場
        state.phase = 'bossIntro'
        state.waveAnnounceTimer = BOSS_INTRO_DURATION
      }
    }
  }
}
