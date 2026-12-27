import { useEffect } from 'react'
import type { GameInput } from '../game/types'
import { KEY_NOTE_MAP, SHIFT_KEY_NOTE_MAP } from '../game/constants'
import { press, release } from '../game/input'

export function useKeyboardInput(inputRef: React.RefObject<GameInput>, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const pressed = new Set<string>()
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return
      const note = (e.shiftKey && SHIFT_KEY_NOTE_MAP[e.key]) || KEY_NOTE_MAP[e.key]
      if (note) {
        pressed.add(e.key.toLowerCase())
        press(inputRef.current, note, 'keyboard')
      }
    }
    const up = (e: KeyboardEvent) => {
      if (pressed.delete(e.key.toLowerCase()) && !pressed.size) release(inputRef.current, 'keyboard')
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [inputRef, enabled])
}
