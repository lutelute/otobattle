import type { GameState, Enemy, DisplaySettings, NoteName, ClefType, Boss } from './types'
import { NOTES, getStaffPlacement } from './notes'
import { CANVAS_BASE_WIDTH, CANVAS_BASE_HEIGHT, PLAYER_RADIUS, WAVE_ANNOUNCE_DURATION, COLORS, BEAM_ZIGZAG_AMPLITUDE, BEAM_ZIGZAG_SEGMENTS, BEAM_LIGHTNING_SEGMENTS, PROJECTILE_RADIUS } from './constants'
import { drawSharp, drawNoteHead, drawStem, drawLedgerLine, drawTrebleClef, drawBassClef, drawAltoClef } from './musicGlyphs'
import { getStage, STAGES } from './stages'
import { bossPanelPos } from './boss'

let smuflReady = false
export function setSmuflReady(ready: boolean) { smuflReady = ready }

// SMuFL codepoints
const SMUFL_TREBLE_CLEF = '\uE050'
const SMUFL_BASS_CLEF = '\uE062'
const SMUFL_ALTO_CLEF = '\uE05C'

// テーマカラー
function themeColors(theme: DisplaySettings['theme']) {
  if (theme === 'light') {
    return {
      bgTop: '#e8e8f0',
      bgBottom: '#f5f5f5',
      grid: '#00000010',
      player: '#e94560',
      playerInv: '#e9456080',
      panelBg: '#ffffffee',
      panelBorder: '#00000028',
      panelShadow: '#00000015',
      staffLine: '#00000050',
      noteColor: '#000000',
      clefColor: '#000000c0',
      labelColor: '#555',
      waveText: '#d97706',
      damageFlash: '#ff000030',
      attackWave: '#000000',
      beamCore: '#333333',
    }
  }
  return {
    bgTop: '#0f0f23',
    bgBottom: '#1a1a2e',
    grid: '#ffffff14',
    player: '#e94560',
    playerInv: '#e9456080',
    panelBg: '#f8fafcf0',
    panelBorder: '#00000030',
    panelShadow: '#00000050',
    staffLine: '#00000058',
    noteColor: '#000000',
    clefColor: '#000000c0',
    labelColor: '#94a3b8',
    waveText: '#fbbf24',
    damageFlash: '#ff000030',
    attackWave: '#ffffff',
    beamCore: '#ffffff',
  }
}

export function render(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  canvasWidth: number,
  canvasHeight: number,
) {
  const scaleX = canvasWidth / CANVAS_BASE_WIDTH
  const scaleY = canvasHeight / CANVAS_BASE_HEIGHT
  const scale = Math.min(scaleX, scaleY)
  const c = themeColors(state.settings.theme)

  ctx.save()
  ctx.clearRect(0, 0, canvasWidth, canvasHeight)

  // 画面シェイク（ゲーム座標基準の振幅をピクセルに変換）
  let shakeX = 0, shakeY = 0
  if (state.screenShake > 0) {
    const mag = state.screenShake * 14
    shakeX = (Math.random() - 0.5) * mag
    shakeY = (Math.random() - 0.5) * mag
  }
  const offsetX = (canvasWidth - CANVAS_BASE_WIDTH * scale) / 2 + shakeX * scale
  const offsetY = (canvasHeight - CANVAS_BASE_HEIGHT * scale) / 2 + shakeY * scale
  ctx.translate(offsetX, offsetY)
  ctx.scale(scale, scale)

  // 背景（グラデーション）
  const bgGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_BASE_HEIGHT)
  bgGrad.addColorStop(0, c.bgTop)
  bgGrad.addColorStop(1, c.bgBottom)
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, CANVAS_BASE_WIDTH, CANVAS_BASE_HEIGHT)
  ctx.strokeStyle = c.grid
  ctx.lineWidth = 1
  for (let x = 0; x < CANVAS_BASE_WIDTH; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, CANVAS_BASE_HEIGHT); ctx.stroke()
  }
  for (let y = 0; y < CANVAS_BASE_HEIGHT; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CANVAS_BASE_WIDTH, y); ctx.stroke()
  }

  drawParticles(ctx, state)

  for (const enemy of state.enemies) {
    drawEnemy(ctx, enemy, state, c)
  }

  // ボス
  if (state.boss) {
    drawBoss(ctx, state.boss, state, c)
  }

  // ビーム描画
  for (const beam of state.beams) {
    drawBeam(ctx, beam, c.beamCore)
  }

  // 狙撃弾（プレイヤーの下層から発射されるように先に描画）
  for (const proj of state.projectiles) {
    drawProjectile(ctx, proj)
  }

  drawPlayer(ctx, state, c)

  // 照準レティクル（プレイ中のみ）
  if (state.phase !== 'title' && state.phase !== 'gameover') {
    drawAim(ctx, state)
  }

  if (state.lastNoteAttack && state.noteAttackTimer > 0) {
    const progress = 1 - state.noteAttackTimer / 0.5
    const r = progress * 200
    const waveColor = COLORS.noteColors[state.lastNoteAttack] ?? c.attackWave
    ctx.save()
    ctx.globalAlpha = (1 - progress) * 0.3
    ctx.strokeStyle = waveColor
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(state.player.pos.x, state.player.pos.y, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  if (state.phase === 'waveAnnounce') {
    const stageDef = getStage(state.stage)
    const progress = 1 - state.waveAnnounceTimer / WAVE_ANNOUNCE_DURATION
    const alpha = progress < 0.5 ? progress * 2 : (1 - progress) * 2
    const cx = CANVAS_BASE_WIDTH / 2
    const cy = CANVAS_BASE_HEIGHT / 2
    ctx.save()
    ctx.globalAlpha = Math.max(0, alpha)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    // STAGE n － ステージ名
    ctx.fillStyle = c.waveText
    ctx.font = 'bold 20px monospace'
    ctx.fillText(`STAGE ${state.stage}  ${stageDef.name}`, cx, cy - 86)
    // WAVE n / total
    ctx.fillStyle = c.noteColor === '#000000' ? '#000000' : '#e2e8f0'
    ctx.font = 'bold 34px monospace'
    ctx.fillText(`WAVE ${state.stageWave} / ${stageDef.wavesPerStage}`, cx, cy - 48)
    ctx.restore()
  }

  if (state.phase === 'stageClear') {
    const cx = CANVAS_BASE_WIDTH / 2
    const cy = CANVAS_BASE_HEIGHT / 2
    const pulse = 0.7 + 0.3 * Math.sin(state.time * 5)
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.globalAlpha = pulse
    ctx.fillStyle = c.waveText
    ctx.font = 'bold 40px monospace'
    ctx.fillText(state.trial?.rush ? `CLEAR  ${state.stage} / ${STAGES.length}` : 'STAGE CLEAR!', cx, cy - 50)
    ctx.globalAlpha = 1
    ctx.fillStyle = c.noteColor === '#000000' ? '#333333' : '#e2e8f0'
    ctx.font = 'bold 16px monospace'
    ctx.fillText(`SCORE  ${state.score.toLocaleString()}`, cx, cy)
    ctx.restore()
  }

  if (state.phase === 'bossIntro') {
    const cx = CANVAS_BASE_WIDTH / 2
    const cy = CANVAS_BASE_HEIGHT / 2
    const blink = 0.5 + 0.5 * Math.sin(state.time * 9)
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.globalAlpha = 0.4 + 0.6 * blink
    ctx.fillStyle = '#ef4444'
    ctx.font = 'bold 30px monospace'
    ctx.fillText('⚠ WARNING ⚠', cx, cy - 60)
    ctx.globalAlpha = 1
    ctx.fillStyle = c.waveText
    ctx.font = 'bold 22px monospace'
    ctx.fillText(state.trial?.rush ? `#${state.stage}  ${getStage(state.stage).name}` : 'BOSS APPROACHING', cx, cy - 24)
    ctx.restore()
  }

  // スコアポップ（最前面付近）
  for (const sp of state.scorePops) {
    drawScorePop(ctx, sp)
  }

  if (state.player.damageFlash > 0) {
    ctx.fillStyle = c.damageFlash
    ctx.fillRect(0, 0, CANVAS_BASE_WIDTH, CANVAS_BASE_HEIGHT)
  }

  ctx.restore()
}

/** 狙撃弾: 尾を引く閃光＋白コア＋グロー */
function drawProjectile(ctx: CanvasRenderingContext2D, p: import('./types').Projectile) {
  const tailStart = {
    x: p.from.x + (p.pos.x - p.from.x) * 0.55,
    y: p.from.y + (p.pos.y - p.from.y) * 0.55,
  }
  ctx.save()
  ctx.lineCap = 'round'
  // 尾
  ctx.globalAlpha = 0.45
  ctx.strokeStyle = p.color
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(tailStart.x, tailStart.y)
  ctx.lineTo(p.pos.x, p.pos.y)
  ctx.stroke()
  // 外グロー
  ctx.globalAlpha = 0.6
  ctx.fillStyle = p.color
  ctx.beginPath()
  ctx.arc(p.pos.x, p.pos.y, PROJECTILE_RADIUS * 1.9, 0, Math.PI * 2)
  ctx.fill()
  // 白コア
  ctx.globalAlpha = 1
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(p.pos.x, p.pos.y, PROJECTILE_RADIUS, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/** スコアポップ */
function drawScorePop(ctx: CanvasRenderingContext2D, sp: import('./types').ScorePop) {
  const a = Math.min(1, sp.life / sp.maxLife)
  ctx.save()
  ctx.globalAlpha = a
  ctx.font = 'bold 16px monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = 3
  ctx.strokeStyle = 'rgba(0,0,0,0.6)'
  ctx.strokeText(`+${sp.value}`, sp.pos.x, sp.pos.y)
  ctx.fillStyle = sp.color
  ctx.fillText(`+${sp.value}`, sp.pos.x, sp.pos.y)
  ctx.restore()
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  c: ReturnType<typeof themeColors>,
) {
  const { player } = state
  const inv = state.time < player.invincibleUntil
  ctx.save()
  ctx.translate(player.pos.x, player.pos.y)
  if (inv) ctx.globalAlpha = 0.3 + 0.4 * Math.abs(Math.sin(state.time * 10))
  ctx.fillStyle = inv ? c.playerInv : c.player
  ctx.beginPath()
  const r = PLAYER_RADIUS
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8 - Math.PI / 8
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#ffffff40'
  ctx.fillRect(-6, -6, 4, 4)
  ctx.fillRect(2, -6, 4, 4)
  ctx.fillRect(-4, 2, 8, 4)
  ctx.restore()
}

const AIM_COLOR = '#5eead4'  // 照準のシアン（テーマ非依存）

/** 照準レティクル + プレイヤー→照準の補助線 */
function drawAim(ctx: CanvasRenderingContext2D, state: GameState) {
  const { aim, player } = state
  const t = state.time

  // プレイヤー → 照準 の補助線
  ctx.save()
  ctx.globalAlpha = 0.22
  ctx.strokeStyle = AIM_COLOR
  ctx.lineWidth = 1
  ctx.setLineDash([4, 6])
  ctx.beginPath()
  ctx.moveTo(player.pos.x, player.pos.y)
  ctx.lineTo(aim.x, aim.y)
  ctx.stroke()
  ctx.restore()

  // レティクル本体（ゆっくり回転）
  ctx.save()
  ctx.translate(aim.x, aim.y)
  ctx.rotate(t * 0.6)
  ctx.strokeStyle = AIM_COLOR
  ctx.shadowColor = AIM_COLOR
  ctx.shadowBlur = 8
  ctx.globalAlpha = 0.9
  ctx.lineWidth = 2
  const r = 13
  // 外周（4分割の弧）
  for (let i = 0; i < 4; i++) {
    const a0 = (Math.PI / 2) * i + 0.35
    const a1 = (Math.PI / 2) * i + Math.PI / 2 - 0.35
    ctx.beginPath()
    ctx.arc(0, 0, r, a0, a1)
    ctx.stroke()
  }
  ctx.restore()

  // 十字（固定）
  ctx.save()
  ctx.translate(aim.x, aim.y)
  ctx.strokeStyle = AIM_COLOR
  ctx.globalAlpha = 0.85
  ctx.lineWidth = 1.5
  const r2 = 13
  ctx.beginPath()
  ctx.moveTo(-r2 - 5, 0); ctx.lineTo(-5, 0)
  ctx.moveTo(r2 + 5, 0); ctx.lineTo(5, 0)
  ctx.moveTo(0, -r2 - 5); ctx.lineTo(0, -5)
  ctx.moveTo(0, r2 + 5); ctx.lineTo(0, 5)
  ctx.stroke()
  // 中心ドット
  ctx.fillStyle = AIM_COLOR
  ctx.globalAlpha = 0.6
  ctx.beginPath()
  ctx.arc(0, 0, 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

// 五線譜パネルの基準寸法（敵・ボス共通）
const PANEL_LINE_GAP = 12
const PANEL_STAFF_H = PANEL_LINE_GAP * 4      // 48px
const PANEL_PAD = 22
const PANEL_H = PANEL_STAFF_H + PANEL_PAD * 2 // 92px

/**
 * 五線譜パネルを原点中心に描画（白パネル + 五線 + 記号 + 音符 + ソルフェージュ）
 * 敵とボスの要求パネルで共通利用する
 */
export function drawReview(ctx: CanvasRenderingContext2D, note: NoteName, clef: ClefType) {
  ctx.save()
  ctx.clearRect(0, 0, 240, 200)
  ctx.setTransform(2, 0, 0, 2, 120, 100)
  drawStaffPanel(ctx, note, clef, false, themeColors('light'), 108)
  ctx.restore()
}

function drawStaffPanel(
  ctx: CanvasRenderingContext2D,
  note: NoteName,
  clef: ClefType,
  showSolfege: boolean,
  c: ReturnType<typeof themeColors>,
  staffW: number,
) {
  const noteInfo = NOTES[note]
  const placement = getStaffPlacement(note, clef)
  const lineGap = PANEL_LINE_GAP
  const staffH = PANEL_STAFF_H
  const panelH = PANEL_H
  const panelTop = -panelH / 2

  // パネル背景（影付き）
  ctx.save()
  ctx.shadowColor = c.panelShadow
  ctx.shadowBlur = 8
  ctx.shadowOffsetY = 2
  ctx.fillStyle = c.panelBg
  roundRect(ctx, -staffW / 2, panelTop, staffW, panelH, 6)
  ctx.fill()
  ctx.restore()
  ctx.strokeStyle = c.panelBorder
  ctx.lineWidth = 1
  roundRect(ctx, -staffW / 2, panelTop, staffW, panelH, 6)
  ctx.stroke()

  const staffTop = panelTop + PANEL_PAD
  const staffBottom = staffTop + staffH

  // 五線
  ctx.strokeStyle = c.staffLine
  ctx.lineWidth = 1.0
  for (let i = 0; i < 5; i++) {
    const ly = staffTop + i * lineGap
    ctx.beginPath()
    ctx.moveTo(-staffW / 2 + 5, ly)
    ctx.lineTo(staffW / 2 - 5, ly)
    ctx.stroke()
  }

  // 記号（ト音 / ヘ音 / ハ音）
  const clefX = -staffW / 2 + 16
  if (smuflReady) {
    ctx.fillStyle = c.clefColor
    ctx.textAlign = 'center'
    ctx.font = `${lineGap * 4}px Bravura`
    ctx.textBaseline = 'alphabetic'
    if (clef === 'bass') ctx.fillText(SMUFL_BASS_CLEF, clefX, staffTop + 1 * lineGap)
    else if (clef === 'alto') ctx.fillText(SMUFL_ALTO_CLEF, clefX, staffTop + 2 * lineGap)
    else ctx.fillText(SMUFL_TREBLE_CLEF, clefX, staffTop + 3 * lineGap)
  } else {
    if (clef === 'bass') drawBassClef(ctx, clefX, staffTop + 1 * lineGap, staffH, c.clefColor)
    else if (clef === 'alto') drawAltoClef(ctx, clefX, staffTop + 2 * lineGap, staffH, c.clefColor)
    else drawTrebleClef(ctx, clefX, staffTop + 3 * lineGap, staffH, c.clefColor)
  }

  // 音符
  const noteX = 10
  const halfGap = lineGap / 2
  const noteY = staffBottom - placement.steps * halfGap
  if (placement.needsLedger) {
    if (clef === 'treble') drawLedgerLine(ctx, noteX, staffBottom + lineGap, 22, c.staffLine)
    else drawLedgerLine(ctx, noteX, staffTop - lineGap, 22, c.staffLine)
  }
  if (noteInfo.isSharp) drawSharp(ctx, noteX - 14, noteY, 10, c.noteColor + 'cc')
  const noteSize = halfGap + 2
  drawNoteHead(ctx, noteX, noteY, noteSize, c.noteColor)
  drawStem(ctx, noteX, noteY, noteSize, placement.steps < 4, c.noteColor)

  // ソルフェージュ
  if (showSolfege) {
    ctx.fillStyle = c.labelColor
    ctx.font = 'bold 10px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillText(noteInfo.solfege, 0, panelTop + panelH + 4)
  }
}

/** 敵の描画: 五線譜パネル（＋インベーダーアイコン）を上下に揺らして表示 */
function drawEnemy(
  ctx: CanvasRenderingContext2D,
  enemy: Enemy,
  state: GameState,
  c: ReturnType<typeof themeColors>,
) {
  ctx.save()
  ctx.translate(enemy.pos.x, enemy.pos.y)
  const phase = (enemy.id * 1.37) % (Math.PI * 2)
  ctx.translate(0, Math.sin(state.time * 3 + phase) * 1.5)
  if (enemy.hitFlash > 0) ctx.globalAlpha = 0.5

  drawStaffPanel(ctx, enemy.note, enemy.clef, state.settings.showSolfege, c, enemy.radius * 2 + 40)

  if (enemy.enemyType === 'invader') {
    drawInvaderIcon(ctx, 0, -PANEL_H / 2 - 12, NOTES[enemy.note].color)
  }
  ctx.restore()
}

/** ボスの描画: 本体（脈動する棘付きボディ）＋ HPバー ＋ 要求音名パネル */
function drawBoss(
  ctx: CanvasRenderingContext2D,
  boss: Boss,
  state: GameState,
  c: ReturnType<typeof themeColors>,
) {
  const t = state.time
  const flash = boss.hitFlash > 0

  // 本体
  ctx.save()
  ctx.translate(boss.pos.x, boss.pos.y)
  ctx.shadowColor = flash ? '#ffffff' : '#e94560'
  ctx.shadowBlur = flash ? 32 : 18
  ctx.fillStyle = flash ? '#ffffff' : '#7f1d2e'
  const r = boss.radius * (1 + Math.sin(t * 2) * 0.03)
  const spikes = 10
  ctx.beginPath()
  for (let i = 0; i < spikes * 2; i++) {
    const a = (Math.PI * i) / spikes - Math.PI / 2
    const rr = i % 2 === 0 ? r : r * 0.72
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
  }
  ctx.closePath()
  ctx.fill()
  ctx.shadowBlur = 0
  // 内側コア
  ctx.fillStyle = flash ? '#e94560' : 'rgba(233,69,96,0.4)'
  ctx.beginPath(); ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2); ctx.fill()
  // 目
  ctx.fillStyle = '#fde047'
  ctx.beginPath(); ctx.arc(-r * 0.22, -r * 0.08, r * 0.12, 0, Math.PI * 2); ctx.fill()
  ctx.beginPath(); ctx.arc(r * 0.22, -r * 0.08, r * 0.12, 0, Math.PI * 2); ctx.fill()
  ctx.restore()

  // HPバー
  const barW = boss.radius * 2.4
  const barH = 10
  const barX = boss.pos.x - barW / 2
  const barY = boss.pos.y - boss.radius - 28
  ctx.save()
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  roundRect(ctx, barX - 2, barY - 2, barW + 4, barH + 4, 4); ctx.fill()
  ctx.fillStyle = '#3f1620'
  roundRect(ctx, barX, barY, barW, barH, 3); ctx.fill()
  const frac = Math.max(0, boss.hp / boss.maxHp)
  ctx.fillStyle = '#e94560'
  roundRect(ctx, barX, barY, barW * frac, barH, 3); ctx.fill()
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'
  ctx.lineWidth = 1
  for (let i = 1; i < boss.maxHp; i++) {
    const x = barX + (barW * i) / boss.maxHp
    ctx.beginPath(); ctx.moveTo(x, barY); ctx.lineTo(x, barY + barH); ctx.stroke()
  }
  ctx.restore()

  // 要求音名パネル
  for (let i = 0; i < boss.panels.length; i++) {
    const panel = boss.panels[i]
    if (!panel.alive) continue
    const p = bossPanelPos(boss, i)
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.scale(0.82, 0.82)
    drawStaffPanel(ctx, panel.note, panel.clef, state.settings.showSolfege, c, 64)
    ctx.restore()
  }
}

/**
 * ビームパスのポイント列を生成する
 * straight: 始点→終点の直線
 * zigzag: 交互に垂直方向へオフセットするセグメント
 * lightning: より少ないセグメントで大きなランダムオフセット
 */
function generateBeamPath(beam: import('./types').Beam): { x: number; y: number }[] {
  const style = beam.style ?? 'straight'

  if (style === 'straight') {
    return [beam.from, beam.to]
  }

  const dx = beam.to.x - beam.from.x
  const dy = beam.to.y - beam.from.y
  const len = Math.sqrt(dx * dx + dy * dy)
  if (len === 0) return [beam.from, beam.to]

  // 垂直方向の単位ベクトル
  const perpX = -dy / len
  const perpY = dx / len

  const segments = style === 'zigzag' ? BEAM_ZIGZAG_SEGMENTS : BEAM_LIGHTNING_SEGMENTS
  const amplitude = style === 'zigzag' ? BEAM_ZIGZAG_AMPLITUDE : BEAM_ZIGZAG_AMPLITUDE * 2.5

  const points: { x: number; y: number }[] = [{ x: beam.from.x, y: beam.from.y }]

  // ビーム位置ベースのシード値（同じビームは同じパスを描く）
  const seed = Math.abs(beam.from.x * 73 + beam.from.y * 137 + beam.to.x * 59 + beam.to.y * 97)

  for (let i = 1; i < segments; i++) {
    const t = i / segments
    const baseX = beam.from.x + dx * t
    const baseY = beam.from.y + dy * t

    let offset: number
    if (style === 'zigzag') {
      // 均一な交互オフセット
      offset = (i % 2 === 0 ? 1 : -1) * amplitude
    } else {
      // lightning: 疑似ランダムオフセット（大きめ）
      const pseudoRandom = Math.sin(seed + i * 12.9898) * 43758.5453
      offset = (pseudoRandom - Math.floor(pseudoRandom) - 0.5) * 2 * amplitude
    }

    points.push({
      x: baseX + perpX * offset,
      y: baseY + perpY * offset,
    })
  }

  points.push({ x: beam.to.x, y: beam.to.y })
  return points
}

/** ポイント列を結ぶパスをストロークする */
function strokeBeamPath(ctx: CanvasRenderingContext2D, points: { x: number; y: number }[]) {
  if (points.length === 0) return
  ctx.beginPath()
  ctx.moveTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y)
  }
  ctx.stroke()
}

function drawBeam(ctx: CanvasRenderingContext2D, beam: import('./types').Beam, coreColor: string) {
  const alpha = beam.life / beam.maxLife
  const points = generateBeamPath(beam)

  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // 太いグロー
  ctx.globalAlpha = alpha * 0.3
  ctx.strokeStyle = beam.color
  ctx.lineWidth = 8
  strokeBeamPath(ctx, points)

  // 細いコア（テーマ対応）
  ctx.globalAlpha = alpha * 0.9
  ctx.strokeStyle = coreColor
  ctx.lineWidth = 2
  strokeBeamPath(ctx, points)

  // 中間色
  ctx.globalAlpha = alpha * 0.7
  ctx.strokeStyle = beam.color
  ctx.lineWidth = 4
  strokeBeamPath(ctx, points)

  ctx.restore()
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.arcTo(x + w, y, x + w, y + r, r)
  ctx.lineTo(x + w, y + h - r)
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r)
  ctx.lineTo(x + r, y + h)
  ctx.arcTo(x, y + h, x, y + h - r, r)
  ctx.lineTo(x, y + r)
  ctx.arcTo(x, y, x + r, y, r)
  ctx.closePath()
}

/** Canvasパスで描くインベーダーシルエット（11x8 ドット, 3px/dot = 33x24px） */
function drawInvaderIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  const pattern = [
    [0,0,1,0,0,0,0,0,1,0,0],
    [0,0,0,1,0,0,0,1,0,0,0],
    [0,0,1,1,1,1,1,1,1,0,0],
    [0,1,1,0,1,1,1,0,1,1,0],
    [1,1,1,1,1,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1,1,0,1],
    [1,0,1,0,0,0,0,0,1,0,1],
    [0,0,0,1,1,0,1,1,0,0,0],
  ]
  const px = 3
  const cols = pattern[0].length
  const rows = pattern.length
  const w = cols * px
  const h = rows * px
  ctx.fillStyle = color
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      if (pattern[r][col]) {
        ctx.fillRect(cx - w / 2 + col * px, cy - h / 2 + r * px, px, px)
      }
    }
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, state: GameState) {
  for (const p of state.particles) {
    const alpha = p.life / p.maxLife
    ctx.globalAlpha = alpha
    ctx.fillStyle = p.color
    const s = p.size * alpha
    ctx.fillRect(p.pos.x - s / 2, p.pos.y - s / 2, s, s)
  }
  ctx.globalAlpha = 1
}
