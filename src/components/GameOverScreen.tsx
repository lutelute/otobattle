import { useEffect, useRef, useState } from 'react'
import { getStage, STAGES } from '../game/stages'
import { bestStars, getBestScore } from '../utils/storage'
import type { GameState, NoteName } from '../game/types'
import { ALL_NOTE_NAMES, NOTES } from '../game/notes'
import { drawReview } from '../game/renderer'
import { playAttackSound } from '../audio/synth'
import { KEY_NOTE_MAP, SHIFT_KEY_NOTE_MAP } from '../game/constants'

type Results = Pick<GameState, 'score' | 'stage' | 'wave' | 'hits' | 'misses' | 'peakCombo' | 'escaped' | 'trial'> & {
  hp: number
  maxHp: number
  stars: number
  record: boolean
  onPractice: () => void
  onRestart: () => void
  onHome: () => void
}

function Review({ escaped }: Pick<Results, 'escaped'>) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState<NoteName | null>(null)
  const target = escaped[index]
  const correct = target && answer === target.note
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (target && ctx) drawReview(ctx, target.note, target.clef)
  }, [target])
  function play(note: NoteName) {
    playAttackSound(note)
    setAnswer(note)
  }
  useEffect(() => {
    if (!target || correct) return
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.altKey || e.ctrlKey || e.repeat) return
      const note = (e.shiftKey && SHIFT_KEY_NOTE_MAP[e.key]) || KEY_NOTE_MAP[e.key]
      if (note) play(note)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [target, correct])
  if (!target) return <strong role="status">全音クリア！ 次のバトルで試そう</strong>
  const hint = NOTES[target.note]
  return (
    <div className="oto-review">
      <b>逃した音をもう一度 {index + 1} / {escaped.length}</b>
      <canvas ref={canvas} width="240" height="200" aria-label="逃した音符の五線譜" />
      <p role="status">{correct ? '正解！' : answer ? 'ヒント' : 'この音を鳴らそう'}
        {answer && ' ' + hint.solfege + '（' + target.note + '）'}</p>
      {correct ? <button className="oto-sub" onClick={() => { setAnswer(null); setIndex(index + 1) }}>
        {index + 1 === escaped.length ? '復習を終える' : '次の音へ →'}
      </button> : <div className="oto-notes">
        {ALL_NOTE_NAMES.map(n => <button key={n} onClick={() => play(n)}
          data-sharp={NOTES[n].isSharp}>{NOTES[n].solfege}</button>)}
      </div>}
    </div>
  )
}

export function GameOverScreen({ stars, trial, stage, onPractice, hp, maxHp, score, wave, hits, misses, peakCombo, escaped, record, onRestart, onHome }: Results) {
  return (
    <div className="oto-overlay">
      <div className="oto-console">
        {trial ? <>
          <p className="oto-kicker">{trial.rush ? 'BOSS RUSH' : getStage(stage).name} ×{trial.speed}</p>
          <h2>{trial.rush ? (stars ? '全ボス撃破！' : (stage - 1) + '体撃破') : stars ? '撃破成功！' : '再挑戦！'}</h2>
          {trial.rush && <div className="oto-road" aria-label="連戦の結果">
            {STAGES.map((s, i) => <span key={s.name} data-state={i + 1 < stage || stars ? 'won' : i + 1 === stage ? 'lost' : 'wait'}>
              {i + 1 < stage || stars ? '✓' : i + 1 === stage ? '×' : i + 1}
            </span>)}
          </div>}
          <strong className="oto-medals">{'★'.repeat(stars)}{'☆'.repeat(3 - stars)}</strong>
          <p>最高 {Math.max(stars, bestStars(trial))}つ星 ・ 残りHP {hp}/{maxHp} ・ ミス {misses}回</p>
        </> : <>
          <p className="oto-kicker">GAME OVER  /  WAVE {wave}</p>
          <h2>{score.toLocaleString()} <small>pts</small></h2>
          <strong>{record ? 'NEW BEST!' : 'BEST ' + getBestScore().toLocaleString()}</strong>
        </>}
        <div className="oto-stats">
          <span><b>{hits}</b>命中</span>
          <span><b>{hits + misses ? Math.round(100 * hits / (hits + misses)) + '%' : '—'}</b>命中率</span>
          <span><b>{peakCombo}</b>最大コンボ</span>
        </div>
        {!!escaped.length && <Review escaped={escaped} />}
        <button className="oto-main" onClick={onRestart}>{trial?.rush ? '１体目から再挑戦' : 'もう一度プレイ'}</button>
        {trial?.rush && !stars && <button className="oto-sub" onClick={onPractice}>「{getStage(stage).name}」だけ練習する</button>}
        <button className="oto-sub" onClick={onHome}>タイトルへ</button>
      </div>
    </div>
  )
}
