import type { NoteName, ClefType } from './types'
import { WHITE_NOTE_NAMES, ALL_NOTE_NAMES } from './notes'
import { BOSS_BASE_HP, BOSS_PANEL_COUNT } from './constants'

/** ステージ定義（難易度とテーマを集約） */
export interface StageDef {
  name: string
  themeHue: number          // 背景テーマの色相（0-360）
  notePool: NoteName[]      // この面で出現する音名
  clefs: ClefType[]         // 使用する音部記号
  enemySpeed: number        // 通常敵の速度(px/s)
  enemiesPerWave: number    // 1ウェーブの敵数
  wavesPerStage: number     // ボス前のウェーブ数
  invaderChance: number     // インベーダー隊列の出現率(0-1)
  bossPanelCount: number    // ボスの同時要求パネル数
  bossHp: number            // ボスのHP段階数
}

const DO_SO: NoteName[] = ['C', 'D', 'E', 'F', 'G']
const WHITE_PLUS_SHARP: NoteName[] = [...WHITE_NOTE_NAMES, 'F#', 'C#', 'G#']

/** 固定ステージ（これを超えたら getStage がループ難化する） */
export const STAGES: StageDef[] = [
  {
    name: 'ハ長調の門', themeHue: 210,
    notePool: DO_SO, clefs: ['treble'],
    enemySpeed: 22, enemiesPerWave: 3, wavesPerStage: 3,
    invaderChance: 0.4, bossPanelCount: 2, bossHp: 3,
  },
  {
    name: '低音の森', themeHue: 150,
    notePool: WHITE_NOTE_NAMES, clefs: ['treble', 'bass'],
    enemySpeed: 26, enemiesPerWave: 4, wavesPerStage: 4,
    invaderChance: 0.5, bossPanelCount: 3, bossHp: 4,
  },
  {
    name: '半音の迷宮', themeHue: 280,
    notePool: WHITE_PLUS_SHARP, clefs: ['treble', 'bass'],
    enemySpeed: 30, enemiesPerWave: 4, wavesPerStage: 4,
    invaderChance: 0.55, bossPanelCount: 3, bossHp: 5,
  },
  {
    name: '三種の調べ', themeHue: 35,
    notePool: ALL_NOTE_NAMES, clefs: ['treble', 'bass', 'alto'],
    enemySpeed: 34, enemiesPerWave: 5, wavesPerStage: 5,
    invaderChance: 0.6, bossPanelCount: BOSS_PANEL_COUNT, bossHp: BOSS_BASE_HP,
  },
  {
    name: '不協和の王', themeHue: 0,
    notePool: ALL_NOTE_NAMES, clefs: ['treble', 'bass', 'alto'],
    enemySpeed: 38, enemiesPerWave: 5, wavesPerStage: 5,
    invaderChance: 0.65, bossPanelCount: 4, bossHp: 6,
  },
]

/** ステージ番号(1始まり)に対応する定義を返す。表を超えたらループ＆難化 */
export function getStage(stageNum: number): StageDef {
  if (stageNum <= STAGES.length) return STAGES[stageNum - 1]
  const base = STAGES[STAGES.length - 1]
  const over = stageNum - STAGES.length
  return {
    ...base,
    name: `混沌 ${over + 1}`,
    enemySpeed: base.enemySpeed + over * 4,
    enemiesPerWave: base.enemiesPerWave + over,
    bossHp: base.bossHp + over,
    bossPanelCount: Math.min(5, base.bossPanelCount + Math.floor(over / 2)),
    themeHue: (base.themeHue + over * 47) % 360,
  }
}
