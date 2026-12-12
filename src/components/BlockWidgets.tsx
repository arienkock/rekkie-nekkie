/**
 * Delen met blokken visuals (docs/division-blocks-practice.md). Support
 * fades from blocks to numbers:
 *
 * BlockTowers (S0): towers of d blocks, each labelled with its
 * multiplication (1 × 5 = 5, 2 × 5 = 10 …), so the towers are read with the
 * table, not counted block by block. Ten towers become a chest (10 × d).
 *
 * TimesStrip (S1, and S2 after a hint): no blocks, the table of d. She taps
 * the product she thinks fits; it says whether it fits in N. The rest is
 * left to her.
 *
 * FactFamily: the house of a fact family (N on the roof, a and b below)
 * with its four sums: 4 × 5 = 20, 5 × 4 = 20, 20 : 5 = 4, 20 : 4 = 5.
 *
 * Blokkie: an original block character who asks her to explain.
 *
 * Nothing tapped here is evidence: answers go through the answer inputs.
 */
import { useState, type ReactElement } from 'react'

/** Above this many loose blocks the pile is drawn in part, with its number. */
const PILE_DRAWN = 90

function Block({ material, small = false }: { material: string; small?: boolean }) {
  return <span className={`mc-block mc-${material}${small ? ' mc-small' : ''}`} aria-hidden />
}

function Tower({ size, material, k }: { size: number; material: string; k: number }) {
  return (
    <span className="mc-tower-wrap">
      <span className="mc-tower" aria-hidden>
        {Array.from({ length: size }, (_, i) => <Block key={i} material={material} />)}
      </span>
      <span className="mc-times"><span>{k} × {size}</span><strong>{k * size}</strong></span>
    </span>
  )
}

function Chest({ size, k }: { size: number; k: number }) {
  return (
    <span className="mc-tower-wrap">
      <span className="mc-chest" aria-hidden />
      <span className="mc-times"><span>{k} × {size}</span><strong>{k * size}</strong></span>
    </span>
  )
}

function Pile({ count, material }: { count: number; material: string }) {
  const drawn = Math.min(count, PILE_DRAWN)
  const small = count > 40
  return (
    <div className={`mc-pile-blocks${small ? ' small' : ''}`}>
      {Array.from({ length: drawn }, (_, i) => <Block key={i} material={material} small={small} />)}
      {count > drawn && <span className="mc-more">+ nog {count - drawn}</span>}
    </div>
  )
}

function Built({ towers, size, material }: { towers: number; size: number; material: string }) {
  const chests = Math.floor(towers / 10)
  const loose = towers % 10
  if (towers === 0) return null
  return (
    <div className="mc-built">
      {Array.from({ length: chests }, (_, i) => <Chest key={`c${i}`} size={size} k={(i + 1) * 10} />)}
      {Array.from({ length: loose }, (_, i) => <Tower key={`t${i}`} size={size} material={material} k={chests * 10 + i + 1} />)}
    </div>
  )
}

/** 'guided': she builds, the towers count in the table. 'built': the result. */
export function BlockTowers({ total, size, material, mode }: { total: number; size: number; material: string; mode: string }) {
  const done = Math.floor(total / size)
  const [built, setBuilt] = useState(0)
  const towers = mode === 'built' ? done : built
  const left = total - towers * size
  const interactive = mode !== 'built'
  const big = total >= 10 * size
  const finished = left < size

  return (
    <figure className={`block-towers mode-${mode}`}>
      <figcaption className="mc-title">{total} blokken · torens van {size}</figcaption>
      <div className="mc-scene" role="img" aria-label={`${towers} × ${size} = ${towers * size}, en ${left} los`}>
        <Built towers={towers} size={size} material={material} />
        {left > 0 && (
          <div className={`mc-left${finished ? ' is-rest' : ''}`}>
            <Pile count={left} material={material} />
            <span className="mc-caption">{finished ? `rest ${left}` : `nog ${left}`}</span>
          </div>
        )}
      </div>
      {interactive && (
        <div className="mc-controls">
          <button type="button" className="btn small mc-build" disabled={left < size} onClick={() => setBuilt((n) => n + 1)}>
            ＋ 1 toren
          </button>
          {big && (
            <button type="button" className="btn small mc-build" disabled={left < 10 * size} onClick={() => setBuilt((n) => n + 10)}>
              ＋ 10 torens
            </button>
          )}
          <button type="button" className="btn ghost small" disabled={built === 0} onClick={() => setBuilt(0)}>
            Opnieuw
          </button>
        </div>
      )}
      {interactive && (
        <p className="mc-status" aria-live="polite">
          {towers === 0
            ? `Tik op ＋ 1 toren${big ? ' of ＋ 10 torens' : ''} om te bouwen.`
            : <><strong>{towers} × {size} = {towers * size}</strong> · nog {left} over</>}
          {finished && towers > 0 && <><br />Er past geen {size} meer in {left}: {left === 0 ? 'geen rest' : `rest ${left}`}.</>}
        </p>
      )}
    </figure>
  )
}

/** The table of `size` as tiles; tapping one says whether it fits in `total`. */
export function TimesStrip({ total, size, mode }: { total: number; size: number; mode: string }) {
  const [tens, setTens] = useState<number | null>(null)
  const [ones, setOnes] = useState<number | null>(null)
  const q = Math.floor(total / size)
  const r = total - q * size
  const chunk = q >= 10
  if (mode === 'hidden') {
    return <p className="times-strip-hidden muted">Hulp nodig? Kies Hint: dan zie je de tafel van {size}.</p>
  }
  const solved = mode === 'solved'
  const base = chunk && tens !== null && tens * size <= total ? tens : 0
  const room = total - base * size
  const tensRow = chunk ? Array.from({ length: Math.min(4, Math.floor(q / 10) + 1) }, (_, i) => (i + 1) * 10) : []
  const onesRow = Array.from({ length: chunk ? 9 : Math.max(10, q + 1) }, (_, i) => i + 1)

  const tile = (k: number, picked: boolean, fits: boolean, onPick: () => void, answer: boolean) => (
    <button key={k} type="button" aria-pressed={picked}
      className={`times-tile${picked ? (fits ? ' fits' : ' too-much') : ''}${solved && answer ? ' answer' : ''}`}
      disabled={solved} onClick={onPick}>
      <span>{k} × {size}</span>
      <strong>{k * size}</strong>
    </button>
  )

  const status = (() => {
    if (solved) return chunk
      ? `${Math.floor(q / 10) * 10} × ${size} + ${q % 10} × ${size} = ${q * size}, rest ${r}`
      : `${q} × ${size} = ${q * size}, rest ${r}`
    if (chunk && tens !== null) {
      if (tens * size > total) return `${tens} × ${size} = ${tens * size} is meer dan ${total}: te veel.`
      if (ones === null) return `${tens} × ${size} = ${tens * size} past. Dan blijft er ${room} over. Hoe vaak past ${size} daarin?`
    }
    const k = ones
    if (k === null) return chunk ? `Tik eerst in de rij 10 ×, 20 ×, …: welke past in ${total}?` : `Tik de grootste keersom die past in ${total}.`
    const limit = chunk ? room : total
    if (k * size > limit) return `${k} × ${size} = ${k * size} is meer dan ${limit}: te veel.`
    return `${k} × ${size} = ${k * size} past in ${limit}. Past er nog een keer ${size} bij?`
  })()

  return (
    <figure className="times-strip">
      <figcaption className="mc-title">{total} : {size} · de tafel van {size}</figcaption>
      {chunk && (
        <div className="times-row">
          {tensRow.map((k) => tile(k, tens === k, k * size <= total, () => { setTens(k); setOnes(null) }, k === Math.floor(q / 10) * 10))}
        </div>
      )}
      <div className="times-row">
        {onesRow.map((k) => tile(k, ones === k, k * size <= (chunk ? room : total), () => setOnes(k), k === (chunk ? q % 10 : q)))}
      </div>
      <p className="mc-status" aria-live="polite">{status}</p>
    </figure>
  )
}

/** A fact family's house and four sums; unknown numbers show as ?. */
export function FactFamily({ a, b, product, show, mode }: { a: number; b: number; product: number; show: string[]; mode: string }) {
  if (mode === 'hidden') {
    return <p className="times-strip-hidden muted">Hulp nodig? Kies Hint: dan zie je de sommenfamilie.</p>
  }
  const all = mode === 'solved'
  const has = (key: string) => all || show.includes(key)
  const aKnown = all || has('ab') || has('ba')
  const A = aKnown ? String(a) : '?'
  const lines: Array<[string, string]> = [
    ['ab', has('ab') ? `${a} × ${b} = ${product}` : `${A} × ${b} = ${product}`],
    ['ba', has('ba') ? `${b} × ${a} = ${product}` : `${b} × ${A} = ${product}`],
    ['Nb', has('Nb') ? `${product} : ${b} = ${a}` : `${product} : ${b} = ?`],
    ['Na', has('Na') ? `${product} : ${a} = ${b}` : aKnown ? `${product} : ${a} = ?` : `${product} : ? = ${b}`],
  ]
  return (
    <figure className="fact-family">
      <div className="ff-house" aria-hidden>
        <div className="ff-roof"><span>{product}</span></div>
        <div className="ff-rooms"><span className={aKnown ? '' : 'unknown'}>{A}</span><span>{b}</span></div>
      </div>
      <div className="ff-sums">
        <figcaption>Sommenfamilie van {product}</figcaption>
        <ul>
          {lines.map(([key, text]) => <li key={key} className={has(key) ? 'known' : 'open'}>{text}</li>)}
        </ul>
      </div>
    </figure>
  )
}

/** Blokkie: an original pixel character. Happy once she has explained it. */
function BlokkieFace({ happy }: { happy: boolean }) {
  // 12 × 12 pixel grid: head, eyes, mouth.
  const px = (x: number, y: number, fill: string, key: string) => <rect key={key} x={x} y={y} width={1} height={1} fill={fill} />
  const cells: ReactElement[] = []
  for (let y = 0; y < 12; y++) {
    for (let x = 0; x < 12; x++) {
      const edge = x === 0 || y === 0 || x === 11 || y === 11
      cells.push(px(x, y, edge ? '#8a4b16' : y < 3 ? '#4f9a3a' : '#e8a25a', `${x}-${y}`))
    }
  }
  const eye = '#2f2a33'
  cells.push(px(3, 5, eye, 'e1'), px(3, 6, eye, 'e2'), px(8, 5, eye, 'e3'), px(8, 6, eye, 'e4'))
  const mouth = happy ? [[3, 8], [4, 9], [5, 9], [6, 9], [7, 9], [8, 8]] : [[4, 9], [5, 9], [6, 9], [7, 9]]
  mouth.forEach(([x, y], i) => cells.push(px(x!, y!, '#7a2e1a', `m${i}`)))
  return (
    <svg className="blokkie-face" viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden>
      {cells}
    </svg>
  )
}

export function Blokkie({ say, material, picture, happy = false }: {
  say: string
  material: string
  picture?: { total: number; size: number }
  happy?: boolean
}) {
  return (
    <figure className="blokkie">
      <div className="blokkie-row">
        <div className="blokkie-avatar">
          <BlokkieFace happy={happy} />
          <span className="blokkie-name">Blokkie</span>
        </div>
        <blockquote className="blokkie-bubble">{say}</blockquote>
      </div>
      {picture && <BlockTowers total={picture.total} size={picture.size} material={material} mode="built" />}
    </figure>
  )
}
