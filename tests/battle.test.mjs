import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runnerImport } from 'vite'

const load = async name => (await runnerImport('./src/game/' + name + '.ts')).module
const { createInitialState, updateGame } = await load('engine')
const { emptyInput, press, release } = await load('input')
const { createBoss, moveBoss, bossPanelPos } = await load('boss')
const { getStage } = await load('stages')
const { NOTES, frequencyToNote } = await load('notes')

function wave() {
  const state = createInitialState()
  const input = emptyInput()
  updateGame(state, 2, input)
  return { state, input }
}

test('同フレーム内の2回のタップは2回発射、押しっぱなしのマイクは1回', () => {
  const { state, input } = wave()
  state.enemies.forEach(e => e.note = 'C')
  for (let i = 0; i < 2; i++) {
    press(input, 'C', 'piano')
    release(input, 'piano')
  }
  for (let i = 0; i < 4; i++) press(input, 'C', 'mic')
  for (let i = 0; i < 8; i++) updateGame(state, .016, input)
  assert.equal(state.hits, 3)
  assert.equal(state.peakCombo, 3)
  assert.equal(state.misses, 0)
})

test('重なった敵が無敵時間に抜けても次のウェーブに進める', () => {
  const { state, input } = wave()
  state.enemies.forEach(e => Object.assign(e, { pos: { ...state.player.pos }, note: 'E', clef: 'alto' }))
  updateGame(state, .01, input)
  assert.equal(state.player.hp, state.player.maxHp - 1)
  assert.deepEqual(state.escaped, [{ note: 'E', clef: 'alto' }])
  for (let i = 0; i < 30; i++) updateGame(state, .05, input)
  assert.equal(state.wave, 2)
})

test('ボス撃破と同時に残敵が当たってもクリア', () => {
  const { state, input } = wave()
  state.player.hp = 1
  state.boss = createBoss(getStage(1))
  state.boss.hp = 1
  state.bossActive = true
  state.boss.panels = [{ note: 'F', alive: true, clef: 'treble' }]
  state.enemies.forEach(e => Object.assign(e, { pos: { ...state.player.pos }, note: 'C' }))
  press(input, 'F', 'keyboard')
  updateGame(state, .01, input)
  assert.equal(state.phase, 'stageClear')
  assert.equal(state.enemies.length, 0)
})

test('高難度でもすべてのボス譜面が画面内', () => {
  const boss = createBoss(getStage(15))
  for (let i = 0; i < 200; i++) {
    moveBoss(boss, .1)
    boss.panels.forEach((_, j) => {
      const { x } = bossPanelPos(boss, j)
      assert.ok(x >= 32 && x <= 768)
    })
  }
})

test('低音のシ、高音のドを含む全オクターブを認識', () => {
  for (const n of Object.values(NOTES)) {
    for (const scale of [.25, .5, 1, 2, 4]) assert.equal(frequencyToNote(n.frequency * scale), n.name)
  }
})

test('選んだボスから直接始まり、練習のクリア後は次の面へ進まない', async () => {
  const { trialStars } = await load('engine')
  for (const stage of [1, 2, 3, 4, 5]) {
    const s = createInitialState(undefined, { stage, speed: 0.7 })
    const input = emptyInput()
    updateGame(s, 4, input)
    assert.equal(s.boss.hp, getStage(stage).bossHp)
    assert.equal(s.enemies.length, 0)
    const t = s.time
    updateGame(s, 0.1, input)
    assert.ok(Math.abs(s.time - t - 0.07) < 1e-8)
    for (let limit = 50; s.boss && limit > 0; limit--) {
      press(input, s.boss.panels.find(p => p.alive).note, 'keyboard')
      updateGame(s, .01, input)
    }
    assert.equal(s.phase, 'stageClear')
    updateGame(s, 5, input)
    assert.equal(s.phase, 'trialClear')
    assert.equal(trialStars(s), 3)
    s.misses++
    assert.equal(trialStars(s), 2)
    s.player.hp--
    assert.equal(trialStars(s), 1)
    updateGame(s, 10, input)
    assert.equal(s.stage, stage)
    assert.equal(s.phase, 'trialClear')
  }
})

test('練習の記録はボスと速度ごとに分かれ、最高点を下げない', async () => {
  const { bestStars, saveStars, getBestScore } = (await runnerImport('./src/utils/storage.ts')).module
  const data = new Map()
  const trial = { stage: 2, speed: 1 }
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true,
      value: { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) } })
    saveStars(trial, 3)
    saveStars(trial, 1)
    const rush = { stage: 1, speed: 1, rush: true }
    saveStars(rush, 2)
    assert.equal(bestStars(rush), 2)
    assert.equal(bestStars({ ...rush, speed: .7 }), 0)
    assert.equal(bestStars(trial), 3)
    assert.equal(bestStars({ stage: 1, speed: 1 }), 0)
    assert.equal(bestStars({ stage: 2, speed: .7 }), 0)
    assert.equal(getBestScore(), 0)
  } finally {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else delete globalThis.localStorage
  }
})

test('５体連戦は残りHPとミスを持ち越し、最終戦だけで星を判定する', async () => {
  const { trialStars } = await load('engine')
  const trial = { stage: 1, speed: 1, rush: true }
  const state = createInitialState(undefined, trial)
  const input = emptyInput()
  state.player.hp--
  state.misses = 1
  let lastHits = 0
  for (let i = 1; i <= 5; i++) {
    assert.equal(state.phase, 'bossIntro')
    assert.equal(state.stage, i)
    assert.equal(state.player.hp, state.player.maxHp - 1)
    assert.equal(trialStars(state), 0)
    updateGame(state, 4, input)
    for (let n = 0; n < 50 && state.boss; n++) {
      press(input, state.boss.panels.find(p => p.alive).note, 'keyboard')
      updateGame(state, .01, input)
    }
    assert.ok(state.hits > lastHits)
    lastHits = state.hits
    assert.equal(state.phase, 'stageClear')
    press(input, 'C', 'keyboard')
    updateGame(state, 6, input)
    assert.deepEqual(input.pending, [])
  }
  assert.equal(state.phase, 'trialClear')
  assert.equal(trialStars(state), 1)
  assert.equal(createInitialState(undefined, trial).stage, 1)
})
