import { useEffect, useState } from 'react'
import type { GameInput } from '../game/types'
import { press, release } from '../game/input'
import { ALL_NOTE_NAMES } from '../game/notes'

export function useMidiInput(inputRef: React.RefObject<GameInput>, enabled: boolean) {
  const [requested, setRequested] = useState(false)
  const [midiDeviceName, setDevice] = useState<string | null>(null)
  const [midiError, setError] = useState<string | null>(null)
  const [activeMidiNote, setNote] = useState<number | null>(null)

  useEffect(() => {
    if (!enabled || !requested) return
    const input = inputRef.current
    let cancelled = false
    let access: MIDIAccess | undefined
    let devices: MIDIInput[] = []
    const held = new Set<number>()
    const onMessage = (e: MIDIMessageEvent) => {
      if (!e.data || e.data.length < 3) return
      const [status, note, velocity] = e.data
      const command = status & 0xf0
      if (command === 0x90 && velocity) {
        held.add(note)
        press(input, ALL_NOTE_NAMES[note % 12], 'midi')
        setNote(note)
      } else if (command === 0x80 || command === 0x90) {
        held.delete(note)
        if (!held.size) release(input, 'midi')
        setNote([...held].at(-1) ?? null)
      }
    }
    function unbind() {
      devices.forEach(d => d.removeEventListener('midimessage', onMessage))
      release(input, 'midi')
      held.clear()
    }
    function bind() {
      if (cancelled || !access) return
      unbind()
      devices = [...access.inputs.values()]
      devices.forEach(d => d.addEventListener('midimessage', onMessage))
      setDevice(devices.length ? devices[0].name || 'Connected' : '接続待ち')
      setNote(null)
    }
    navigator.requestMIDIAccess().then(result => {
      if (cancelled) return
      access = result
      access.addEventListener('statechange', bind)
      bind()
    }).catch(() => {
      if (cancelled) return
      setError('MIDIに接続できません')
      setRequested(false)
    })
    return () => {
      cancelled = true
      access?.removeEventListener('statechange', bind)
      unbind()
    }
  }, [inputRef, enabled, requested])

  const toggleMidi = () => {
    setNote(null)
    setDevice(null)
    setError(null)
    setRequested(v => !v)
  }
  return { midiDeviceName, midiError, activeMidiNote: requested ? activeMidiNote : null,
    toggleMidi: 'requestMIDIAccess' in navigator ? toggleMidi : undefined }
}
