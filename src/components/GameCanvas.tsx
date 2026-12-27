import { useRef, useCallback, useEffect } from 'react'
import type { BossTrial, GameInput, InstrumentType, NoteName } from '../game/types'
import { useGameLoop } from '../hooks/useGameLoop'
import { useKeyboardInput } from '../hooks/useKeyboardInput'
import { useAudio } from '../hooks/useAudio'
import { useMidiInput } from '../hooks/useMidiInput'
import { useCanvasSize } from '../hooks/useCanvasSize'
import { HUD } from './HUD'
import { PianoKeyboard } from './PianoKeyboard'
import { NoteIndicator } from './NoteIndicator'
import { GameOverScreen } from './GameOverScreen'
import { TitleScreen } from './TitleScreen'
import { ensureAudioContext } from '../audio/audioContext'
import { setSmuflReady } from '../game/renderer'
import { CANVAS_BASE_WIDTH, CANVAS_BASE_HEIGHT } from '../game/constants'

export function GameCanvas() {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // Bravuraフォント読み込み検出
  useEffect(() => {
    document.fonts.load('32px Bravura').then(() => {
      setSmuflReady(true)
    }).catch(() => {})
  }, [])

  useCanvasSize(canvasRef, containerRef)
  const { hud, inputRef, stateRef, reset, record, paused, pause, changeSettings } = useGameLoop(canvasRef)

  const isPlaying = hud.phase !== 'title' && hud.phase !== 'gameover' && hud.phase !== 'trialClear'

  const active = isPlaying && !paused
  useKeyboardInput(inputRef, active)
  const handleRestart = async (trial?: BossTrial) => {
    await ensureAudioContext()
    reset(false, trial)
  }

  // 照準: ポインタ座標 → ゲーム座標(800x600) へ逆変換し stateRef.aim を更新
  const handleAim = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return
    const dpr = window.devicePixelRatio || 1
    const px = (e.clientX - rect.left) * dpr   // canvasピクセル
    const py = (e.clientY - rect.top) * dpr
    const scale = Math.min(canvas.width / CANVAS_BASE_WIDTH, canvas.height / CANVAS_BASE_HEIGHT)
    const offsetX = (canvas.width - CANVAS_BASE_WIDTH * scale) / 2
    const offsetY = (canvas.height - CANVAS_BASE_HEIGHT * scale) / 2
    const gx = (px - offsetX) / scale
    const gy = (py - offsetY) / scale
    const aim = stateRef.current.aim
    aim.x = Math.max(0, Math.min(CANVAS_BASE_WIDTH, gx))
    aim.y = Math.max(0, Math.min(CANVAS_BASE_HEIGHT, gy))
  }, [canvasRef, stateRef])

  return (
    <div className="relative w-full h-full flex flex-col">
      <div ref={containerRef} inert={paused} className="flex-1 relative overflow-hidden">
        <canvas
          ref={canvasRef}
          className="absolute inset-0"
          style={{ touchAction: 'none', cursor: isPlaying ? 'crosshair' : 'default' }}
          onPointerMove={handleAim}
          onPointerDown={handleAim}
        />

        {isPlaying && (
          <>
            <HUD stage={hud.stage} trial={hud.trial}
              hp={hud.hp} maxHp={hud.maxHp} score={hud.score} wave={hud.wave} combo={hud.combo}
              settings={hud.settings}
              onToggleSolfege={() => changeSettings({ showSolfege: !hud.settings.showSolfege })}
              onToggleTheme={() => changeSettings({ theme: hud.settings.theme === 'dark' ? 'light' : 'dark' })}
              onChangeInstrument={instrument => changeSettings({ instrument })}
              onPause={() => pause(true)}
            />
          </>
        )}
        {hud.phase === 'title' && (
          <TitleScreen onStart={handleRestart} instrument={hud.settings.instrument}
            onChangeInstrument={instrument => changeSettings({ instrument })} />
        )}
        {(hud.phase === 'gameover' || hud.phase === 'trialClear') && (
          <GameOverScreen {...hud} record={record} onRestart={() => handleRestart(hud.trial)}
            onPractice={() => handleRestart({ stage: hud.stage, speed: hud.trial?.speed ?? 1 })} onHome={() => reset(true)} />
        )}
      </div>
      {isPlaying && (
        <PianoControls inputRef={inputRef} active={active} instrument={hud.settings.instrument} note={hud.lastNoteAttack} />
      )}
      {paused && (
        <div className="oto-overlay" role="dialog" aria-modal="true" aria-label="一時停止">
          <div className="oto-console">
            <p className="oto-kicker">STAGE {hud.stage} · {hud.trial ? 'BOSS ×' + hud.trial.speed : 'WAVE ' + hud.wave}</p>
            <h2>一時停止</h2>
            <p>音符と同じ音を鳴らして敵を撃とう。<br />同じ音が並んだら、照準に近い敵から倒せます。</p>
            <button autoFocus className="oto-main" onClick={() => pause(false)}>続ける</button>
            <button className="oto-sub" onClick={() => reset(true)}>終了してタイトルへ</button>
          </div>
        </div>
      )}
    </div>
  )
}

// ゲーム終了時に接続の希望も破棄。次のプレイヤーにはマイクを自動接続しない。
function PianoControls({ inputRef, active, instrument, note }: {
  inputRef: React.RefObject<GameInput>
  active: boolean
  instrument: InstrumentType
  note: NoteName | null
}) {
  const { micEnabled, micError, detectedNote, toggleMic } = useAudio(inputRef, active, instrument)
  const midi = useMidiInput(inputRef, active)
  return (
    <div inert={!active}>
      <div className="relative">
        <NoteIndicator note={note} micNote={micEnabled ? detectedNote : null} />
      </div>
      <PianoKeyboard inputRef={inputRef} micEnabled={micEnabled} micError={micError}
        onToggleMic={toggleMic} {...midi} />
    </div>
  )
}
