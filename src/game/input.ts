import type { GameInput, NoteName } from './types'

export function emptyInput(): GameInput {
  return { activeNote: null, source: null, pending: [] }
}

// タップが1フレームより短くても、離した時に発音を消さない。
export function press(input: GameInput, note: NoteName, source: NonNullable<GameInput['source']>) {
  if (source === 'mic' && input.source && input.source !== 'mic') return
  if (source !== 'mic' || input.activeNote !== note) {
    if (input.pending.length < 12) input.pending.push(note)
  }
  input.activeNote = note
  input.source = source
}

export function release(input: GameInput, source: GameInput['source']) {
  if (source !== input.source) return
  input.source = null
  input.activeNote = null
}
