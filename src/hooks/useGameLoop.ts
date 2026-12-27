import { useRef, useCallback, useEffect, useState } from 'react'
import type { GameState, DisplaySettings, BossTrial } from '../game/types'
import { createInitialState, updateGame, trialStars } from '../game/engine'
import { emptyInput } from '../game/input'
import { render } from '../game/renderer'
import { playAttackSound, playDamageSound, playGameOverSound, playWaveStartSound } from '../audio/synth'
import { getBestScore, saveBestScore, saveStars } from '../utils/storage'

function title(settings?: DisplaySettings): GameState {
  return { ...createInitialState(settings), phase: 'title' }
}

function snapshot(state: GameState) {
  const { score, wave, stage, combo, phase, lastNoteAttack, hits, misses, peakCombo } = state
  return {
    score, wave, stage, combo, phase, lastNoteAttack, hits, misses, peakCombo,
    trial: state.trial, stars: trialStars(state),
    hp: state.player.hp, maxHp: state.player.maxHp, settings: { ...state.settings },
    escaped: state.escaped.slice(),
  }
}

export function useGameLoop(canvasRef: React.RefObject<HTMLCanvasElement | null>) {
  const [initial] = useState(() => title())
  const stateRef = useRef(initial)
  const inputRef = useRef(emptyInput())
  const lastTime = useRef(0)
  const [hud, setHud] = useState(() => snapshot(initial))
  const [record, setRecord] = useState(false)
  const [paused, setPaused] = useState(false)
  const frozen = useRef(false)

  const pause = useCallback((stop: boolean) => {
    const phase = stateRef.current.phase
    if (phase === 'title' || phase === 'gameover' || phase === 'trialClear') return
    frozen.current = stop
    lastTime.current = 0
    Object.assign(inputRef.current, emptyInput())
    setPaused(stop)
  }, [])

  const reset = useCallback((home: boolean, trial?: BossTrial) => {
    const settings = stateRef.current.settings
    stateRef.current = home ? title(settings) : createInitialState(settings, trial)
    frozen.current = false
    setPaused(false)
    setRecord(false)
    lastTime.current = 0
    Object.assign(inputRef.current, emptyInput())
    setHud(snapshot(stateRef.current))
  }, [])

  useEffect(() => {
    let frame = 0
    let lastHud = 0
    const loop = (time: number) => {
      frame = requestAnimationFrame(loop)
      const canvas = canvasRef.current
      const s = stateRef.current
      if (!canvas || frozen.current || s.phase === 'title' || s.phase === 'gameover' || s.phase === 'trialClear') return
      const dt = lastTime.current ? Math.min((time - lastTime.current) / 1000, 0.05) : 0
      lastTime.current = time
      const hp = s.player.hp
      const { phase, wave } = s
      const attack = phase === 'playing' ? inputRef.current.pending[0] : null
      updateGame(s, dt, inputRef.current)
      if (attack) playAttackSound(attack)
      if (s.player.hp <= 0) {
        playGameOverSound()
        if (!s.trial) {
          setRecord(s.score > getBestScore())
          saveBestScore(s.score)
        }
      } else if (s.player.hp < hp) playDamageSound()
      const stars = trialStars(s)
      if (s.trial && stars) saveStars(s.trial, stars)
      if (wave < s.wave || stars) playWaveStartSound()
      const ctx = canvas.getContext('2d')
      if (ctx) render(ctx, s, canvas.width, canvas.height)
      if (attack || phase !== s.phase || time - lastHud > 100) {
        lastHud = time
        setHud(snapshot(s))
      }
    }
    const hide = () => { if (document.hidden) pause(true) }
    const blur = () => pause(true)
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.repeat) pause(!frozen.current)
    }
    window.addEventListener('blur', blur)
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('keydown', key)
    frame = requestAnimationFrame(loop)
    if (import.meta.env.DEV) {
      ;(window as unknown as Record<string, unknown>).__otoState = () => stateRef.current
    }
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('blur', blur)
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('keydown', key)
    }
  }, [canvasRef, pause])

  const changeSettings = (settings: Partial<DisplaySettings>) => {
    Object.assign(stateRef.current.settings, settings)
    setHud(snapshot(stateRef.current))
  }
  return { hud, inputRef, stateRef, reset, record, paused, pause, changeSettings }
}
