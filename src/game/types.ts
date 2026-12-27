export interface Vec2 { x: number; y: number }

export type NoteName =
  | 'C' | 'C#' | 'D' | 'D#' | 'E'
  | 'F' | 'F#' | 'G' | 'G#' | 'A' | 'A#' | 'B'

export interface NoteInfo {
  name: NoteName
  frequency: number
  solfege: string
  staffPosition: number // semitone-based: 0=C, 1=C#, 2=D, ... 11=B
  isSharp: boolean
  color: string
}

/** 記号タイプ */
export type ClefType = 'treble' | 'bass' | 'alto'

/** 敵タイプ */
export type EnemyType = 'normal' | 'invader'

/** インベーダー型敵の状態 */
export interface InvaderState {
  rowIndex: number      // 隊列内のインデックス
  direction: 1 | -1    // 横移動方向（1=右, -1=左）
  dropTarget: number    // 降下目標Y座標
}

export interface Enemy {
  id: number
  pos: Vec2
  vel: Vec2
  note: NoteName
  clef: ClefType      // ト音記号 or ヘ音記号
  radius: number
  alive: boolean
  spawnTime: number
  hitFlash: number
  shape: EnemyShape   // 個体を区別するための形状
  enemyType: EnemyType
  invaderState?: InvaderState
}

/** 敵の形状バリエーション（同じ音でも形で区別可能） */
export type EnemyShape = 'square' | 'diamond' | 'circle' | 'triangle' | 'hexagon' | 'cross'

export interface Particle {
  pos: Vec2
  vel: Vec2
  life: number
  maxLife: number
  color: string
  size: number
}

/** ビームスタイル */
export type BeamStyle = 'straight' | 'zigzag' | 'lightning'

export interface Beam {
  from: Vec2
  to: Vec2
  color: string
  life: number
  maxLife: number
  style?: BeamStyle
}

/** 狙撃弾（自機 → 敵へ飛ぶ） */
export interface Projectile {
  from: Vec2
  pos: Vec2
  target: Vec2
  targetId: number     // 着弾対象の敵ID（-1 はボス）
  color: string
  progress: number     // 0 → 1 で着弾
  speed: number        // progress / 秒
  value: number        // 着弾時に表示する獲得スコア
}

/** スコアポップ演出 */
export interface ScorePop {
  pos: Vec2
  value: number
  life: number
  maxLife: number
  color: string
}

/** ボスの要求音名パネル */
export interface BossPanel {
  note: NoteName
  clef: ClefType
  alive: boolean
}

/** ボス */
export interface Boss {
  pos: Vec2
  vel: Vec2
  radius: number
  hp: number
  maxHp: number
  phase: number          // 行動フェーズ（HP段階）
  panels: BossPanel[]    // 同時に要求する音名パネル
  patternTimer: number   // 移動・行動パターン用タイマー
  attackTimer: number    // 通常敵放出タイマー
  hitFlash: number
}

export interface Player {
  pos: Vec2
  hp: number
  maxHp: number
  invincibleUntil: number
  damageFlash: number
}

/** 楽器タイプ */
export type InstrumentType = 'piano' | 'violin' | 'viola' | 'cello' | 'guitar' | 'flute' | 'voice'

/** 表示設定 */
export interface DisplaySettings {
  showSolfege: boolean  // カタカナ(ソルフェージュ)表記 on/off
  theme: 'dark' | 'light' // 背景テーマ
  instrument: InstrumentType // 使用楽器（ピッチ検出最適化用）
}

export interface BossTrial {
  rush?: boolean
  stage: number
  speed: 0.7 | 1
}

export interface GameState {
  trial?: BossTrial
  player: Player
  enemies: Enemy[]
  particles: Particle[]
  beams: Beam[]
  hits: number
  misses: number
  peakCombo: number
  escaped: Pick<Enemy, 'note' | 'clef'>[]
  score: number
  wave: number
  waveTimer: number
  enemiesPerWave: number
  enemySpeed: number
  nextEnemyId: number
  phase: 'title' | 'playing' | 'gameover' | 'waveAnnounce' | 'stageClear' | 'bossIntro' | 'trialClear'
  waveAnnounceTimer: number
  time: number
  lastNoteAttack: NoteName | null
  noteAttackTimer: number
  combo: number
  lastAttackTime: number
  // ── 全面改修で追加（照準・ステージ・ボス・演出）──
  aim: Vec2                 // 照準のゲーム座標（800x600 基準）。未操作時は自機正面
  stage: number             // 現在ステージ（1 始まり）
  stageWave: number         // ステージ内ウェーブ番号（1 始まり）
  bossActive: boolean       // ボス戦中か
  boss: Boss | null         // ボス出現中のみ
  projectiles: Projectile[] // 狙撃弾
  scorePops: ScorePop[]     // スコアポップ演出
  screenShake: number       // 画面シェイク残量（秒）
  stageClearTimer: number   // ステージクリア演出タイマー
  settings: DisplaySettings
}

export type GameInput = {
  pending: NoteName[]
  activeNote: NoteName | null
  source: 'keyboard' | 'piano' | 'mic' | 'midi' | null
}
