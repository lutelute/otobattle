import { useEffect, useState } from 'react'
import type { GameInput, NoteName, InstrumentType } from '../game/types'
import { press, release } from '../game/input'
import { createPitchDetector, stopPitchDetector } from '../audio/pitchDetector'
import type { PitchDetectorState } from '../audio/pitchDetector'

export function useAudio(inputRef: React.RefObject<GameInput>, enabled: boolean, instrument: InstrumentType) {
  const [micError, setMicError] = useState<string | null>(null)
  const [detectedNote, setDetectedNote] = useState<NoteName | null>(null)
  const [requested, setRequested] = useState(false)
  useEffect(() => {
    if (!enabled || !requested) return
    let cancelled = false
    let detector: PitchDetectorState | undefined
    const input = inputRef.current
    createPitchDetector(note => {
      if (cancelled) return
      if (note) press(input, note, 'mic')
      else release(input, 'mic')
      setDetectedNote(note)
    }, instrument).then(result => {
      if (cancelled) stopPitchDetector(result)
      else detector = result
    }).catch(() => {
      if (cancelled) return
      setRequested(false)
      setMicError('マイクを使えません。端末の設定を確認してください')
    })
    return () => {
      cancelled = true
      release(input, 'mic')
      if (detector) stopPitchDetector(detector)
    }
  }, [inputRef, enabled, requested, instrument])
  const toggleMic = () => {
    setMicError(null)
    setDetectedNote(null)
    setRequested(v => !v)
  }
  return { micEnabled: enabled && requested, micError, detectedNote, toggleMic }
}
