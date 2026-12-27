import type { BossTrial } from '../game/types'

const BEST_SCORE_KEY = 'otobattle_best_score'

export function getBestScore(): number {
  try {
    return Math.max(0, Number.parseInt(localStorage.getItem(BEST_SCORE_KEY) || '0', 10) || 0)
  } catch { return 0 }
}

export function saveBestScore(score: number): void {
  try {
    if (score > getBestScore()) localStorage.setItem(BEST_SCORE_KEY, String(score))
  } catch { /* 保存できないブラウザでも最後まで遊べる */ }
}

function medalKey({ stage, speed, rush }: BossTrial) {
  if (rush) return 'otobattle_rush_v1_' + speed
  return 'otobattle_trial_v1_' + stage + '_' + speed
}

export function bestStars(trial: BossTrial): number {
  try {
    const n = Number(localStorage.getItem(medalKey(trial)))
    return Number.isInteger(n) && n >= 1 && n <= 3 ? n : 0
  } catch { return 0 }
}

export function saveStars(trial: BossTrial, stars: number) {
  if (stars <= bestStars(trial)) return
  try { localStorage.setItem(medalKey(trial), String(stars)) } catch { /* 保存不可でも再挑戦できる */ }
}
