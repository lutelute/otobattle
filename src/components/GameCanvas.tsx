import { useRef, useCallback, useEffect } from 'react'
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
import { playAttackSound, playDamageSound, playGameOverSound, playWaveStartSound } from '../audio/synth'
import { ensureAudioContext } from '../audio/audioContext'
import { saveBestScore } from '../utils/storage'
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
  const { hud, inputRef, stateRef, startGame, goToTitle } = useGameLoop(canvasRef)

  const isPlaying = hud.phase !== 'title' && hud.phase !== 'gameover'

  useKeyboardInput(inputRef, isPlaying)
  const { micEnabled, micError, detectedNote, enableMic, disableMic } = useAudio(inputRef, isPlaying, hud.settings.instrument)
  const { midiConnected, midiDeviceName, midiError, activeMidiNote } = useMidiInput(inputRef, isPlaying)

  const handleRestart = useCallback(async () => {
    await ensureAudioContext()
    startGame()
  }, [startGame])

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

  // Track previous state for sound effects
  const prevHpRef = useRef(hud.hp)
  const prevWaveRef = useRef(hud.wave)
  const prevPhaseRef = useRef(hud.phase)
  const prevNoteRef = useRef(hud.lastNoteAttack)

  // Sound effect triggers based on HUD state changes
  if (hud.hp < prevHpRef.current && hud.hp > 0) {
    playDamageSound()
  }
  if (hud.phase === 'gameover' && prevPhaseRef.current !== 'gameover') {
    playGameOverSound()
    saveBestScore(hud.score)
  }
  if (hud.wave > prevWaveRef.current) {
    playWaveStartSound()
  }
  if (hud.lastNoteAttack && hud.lastNoteAttack !== prevNoteRef.current) {
    playAttackSound(hud.lastNoteAttack)
  }
  prevHpRef.current = hud.hp
  prevWaveRef.current = hud.wave
  prevPhaseRef.current = hud.phase
  prevNoteRef.current = hud.lastNoteAttack

  return (
    <div className="relative w-full h-full flex flex-col">
      <div ref={containerRef} className="flex-1 relative overflow-hidden">
        <canvas
          ref={canvasRef}
          className="absolute inset-0"
          style={{ touchAction: 'none', cursor: isPlaying ? 'crosshair' : 'default' }}
          onPointerMove={handleAim}
          onPointerDown={handleAim}
        />

        {isPlaying && (
          <>
            <HUD
              hp={hud.hp} maxHp={hud.maxHp} score={hud.score} wave={hud.wave} combo={hud.combo}
              settings={hud.settings}
              onToggleSolfege={() => {
                stateRef.current.settings.showSolfege = !stateRef.current.settings.showSolfege
              }}
              onToggleTheme={() => {
                stateRef.current.settings.theme = stateRef.current.settings.theme === 'dark' ? 'light' : 'dark'
              }}
              onChangeInstrument={(inst) => {
                stateRef.current.settings.instrument = inst
              }}
              onHome={goToTitle}
            />
            <NoteIndicator note={hud.lastNoteAttack} micNote={detectedNote} />
          </>
        )}

        {hud.phase === 'title' && (
          <TitleScreen
            onStart={handleRestart}
            instrument={hud.settings.instrument}
            onChangeInstrument={(inst) => {
              stateRef.current.settings.instrument = inst
            }}
          />
        )}

        {hud.phase === 'gameover' && (
          <GameOverScreen score={hud.score} wave={hud.wave} onRestart={handleRestart} onHome={goToTitle} />
        )}
      </div>

      {isPlaying && (
        <PianoKeyboard
          inputRef={inputRef}
          micEnabled={micEnabled}
          micError={micError}
          onToggleMic={() => micEnabled ? disableMic() : enableMic()}
          midiConnected={midiConnected}
          midiDeviceName={midiDeviceName}
          midiError={midiError}
          activeMidiNote={activeMidiNote}
        />
      )}
    </div>
  )
}
