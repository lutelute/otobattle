import { useState } from 'react'
import { STAGES } from '../game/stages'
import { bestStars } from '../utils/storage'
import { INSTRUMENT_PROFILES } from '../audio/pitchDetector'
import { getBestScore } from '../utils/storage'
import type { BossTrial, InstrumentType } from '../game/types'

const instruments = Object.keys(INSTRUMENT_PROFILES) as InstrumentType[]

interface TitleScreenProps {
  onStart: (trial?: BossTrial) => void
  instrument: InstrumentType
  onChangeInstrument: (inst: InstrumentType) => void
}

export function TitleScreen({ onStart, instrument, onChangeInstrument }: TitleScreenProps) {
  const [arena, setArena] = useState(false)
  const [speed, setSpeed] = useState<BossTrial['speed']>(0.7)
  if (arena) return (
    <div className="oto-overlay">
      <div className="oto-console oto-arena">
        <p className="oto-kicker">BOSS TRAINING</p>
        <h2>ボス練習</h2>
        <p>パネルと同じ音をすべて鳴らして、ボスを倒そう。<br/>撃破・ノーダメージ・ミスなしで星を１つずつ。</p>
        <div className="oto-tempo">
          {([0.7, 1] as const).map(rate => (
            <button key={rate} aria-pressed={speed === rate} onClick={() => setSpeed(rate)}>
              {rate === 1 ? '本番の速さ' : 'ゆっくり ×0.7'}
            </button>
          ))}
        </div>
        <button className="oto-rush" onClick={() => onStart({ stage: 1, speed, rush: true })}>
          <span>全{STAGES.length}体に連続挑戦<small>HPを引き継いで最後まで戦おう</small></span>
          <strong>最高 {bestStars({ stage: 1, speed, rush: true })}★</strong>
        </button>
        {STAGES.map((stage, i) => {
          const trial = { stage: i + 1, speed }
          const stars = bestStars(trial)
          const signs = stage.clefs.map(c => ({ treble: 'ト', bass: 'ヘ', alto: 'ハ' })[c]).join('・')
          return (
            <button key={stage.name} className="oto-rival" onClick={() => onStart(trial)}>
              <b style={{ color: 'hsl(' + stage.themeHue + ' 90% 77%)' }}>0{i + 1}</b>
              <span>{stage.name}<small>{signs}音記号 {stage.notePool.length}音 HP {stage.bossHp}</small></span>
              <strong aria-label={'最高 ' + stars + 'つ星'}>{'★'.repeat(stars) + '☆'.repeat(3 - stars)}</strong>
            </button>
          )
        })}
        <button className="oto-sub" onClick={() => setArena(false)}>タイトルへ</button>
      </div>
    </div>
  )
  return (
    <div className="oto-overlay">
      <div className="oto-console oto-title">
        <p className="oto-kicker">BEST {getBestScore().toLocaleString()}</p>
        <svg viewBox="0 0 400 122" aria-hidden="true">
          <defs>
            <linearGradient id="sun" x2="0" y2="1">
              <stop stopColor="#ffdf83"/><stop offset="1" stopColor="#fe4287"/>
            </linearGradient>
          </defs>
          <circle cx="200" cy="63" r="59" fill="url(#sun)"/>
          {[0,1,2,3,4].map(i => <path key={i} d={`M0 ${51+i*12}H400`} stroke="#111331" strokeWidth={i+2}/>)}
          <path fill="#252252" stroke="#7664d4" d="M0 66l45 18 35-28 68 44 28-9 62 8 45-27 31 11 45-42 41 25v56H0Z"/>
          <path fill="#10142f" d="M0 76l74 24 46-9 61 24 69-16 64 5 86-38v56H0Z"/>
          <g fill="#7cf7ed">
            {[49,107,288,356].map((x,i) => <path key={x} transform={`translate(${x} ${i%2 ? 16 : 40})`}
              d="M0 0h14v5H4v17h-4v3h-10v-3h-3v-6h4v-3h9Z"/>)}
          </g>
          <path fill="#f5fdff" stroke="#37244d" strokeWidth="3" d="M200 38l39 61-28-7-11 19-11-19-28 7Z"/>
          <path fill="#ed356e" d="M200 57l14 28h-28Z"/>
          <path fill="#64f5ff" d="M195 110h10l-5 12Z"/>
        </svg>
        <h1>Oto<span>Battle</span></h1>
        <p>敵の五線を読んで、同じ音で撃ち落とそう。</p>
        <button className="oto-main" onClick={() => onStart()}>▶ バトル開始</button>
        <button className="oto-sub" onClick={() => setArena(true)}>ボス練習 <span>１体ずつ ／ ５体連戦</span></button>
        <label>マイクで使う楽器
          <select value={instrument} onChange={e => onChangeInstrument(e.target.value as InstrumentType)}>
            {instruments.map(inst => <option key={inst} value={inst}>{INSTRUMENT_PROFILES[inst].label}</option>)}
          </select>
        </label>
        <p className="oto-help">画面の鍵盤か C D E F G A B で演奏（Shift で♯）<br/>マイク・MIDI は開始後に接続 ／ Esc で休憩</p>
      </div>
    </div>
  )
}
