/**
 * Delen met blokken visuals (docs/division-blocks-practice.md).
 *
 * BlockTowers: N blocks and towers of d. She builds towers herself (one at a
 * time, or ten at once as a chest) until fewer than d blocks are left: that
 * is the rest. Building is a manipulative, not an answer: nothing she taps
 * here is evidence.
 *
 * Blokkie: an original block character who is learning to divide too and
 * asks her to explain.
 */
import { useState, type ReactElement } from 'react'

type TowerMode = 'guided' | 'build' | 'pile' | 'built'

/** Above this many loose blocks the pile is drawn in part, with its number. */
const PILE_DRAWN = 90

function Block({ material, small = false }: { material: string; small?: boolean }) {
  return <span className={`mc-block mc-${material}${small ? ' mc-small' : ''}`} aria-hidden />
}

function Tower({ size, material }: { size: number; material: string }) {
  return (
    <span className="mc-tower" aria-hidden>
      {Array.from({ length: size }, (_, i) => <Block key={i} material={material} />)}
    </span>
  )
}

function Chest({ size }: { size: number }) {
  return (
    <span className="mc-chest-wrap">
      <span className="mc-chest" aria-hidden />
      <span className="mc-caption">10 torens<br />{10 * size} blokken</span>
    </span>
  )
}

function Pile({ count, material }: { count: number; material: string }) {
  const drawn = Math.min(count, PILE_DRAWN)
  const small = count > 40
  return (
    <div className="mc-pile">
      <div className={`mc-pile-blocks${small ? ' small' : ''}`}>
        {Array.from({ length: drawn }, (_, i) => <Block key={i} material={material} small={small} />)}
        {count > drawn && <span className="mc-more">+ nog {count - drawn}</span>}
      </div>
    </div>
  )
}

function Built({ towers, size, material }: { towers: number; size: number; material: string }) {
  const chests = Math.floor(towers / 10)
  const loose = towers % 10
  if (towers === 0) return null
  return (
    <div className="mc-built">
      {Array.from({ length: chests }, (_, i) => <Chest key={`c${i}`} size={size} />)}
      {Array.from({ length: loose }, (_, i) => <Tower key={`t${i}`} size={size} material={material} />)}
    </div>
  )
}

export function BlockTowers({ total, size, material, mode }: { total: number; size: number; material: string; mode: TowerMode }) {
  const done = Math.floor(total / size)
  const [built, setBuilt] = useState(mode === 'built' ? done : 0)
  const towers = mode === 'built' ? done : built
  const left = total - towers * size
  const interactive = mode === 'guided' || mode === 'build'
  const big = total >= 10 * size
  const finished = left < size

  return (
    <figure className={`block-towers mode-${mode}`}>
      <figcaption className="mc-title">
        {total} blokken · torens van {size}
      </figcaption>
      <div className="mc-scene" role="img"
        aria-label={mode === 'pile' ? `${total} losse blokken` : `${towers} torens van ${size} en ${left} losse blokken`}>
        {mode !== 'pile' && <Built towers={towers} size={size} material={material} />}
        {left > 0 && (
          <div className={`mc-left${finished && mode !== 'pile' && mode !== 'build' ? ' is-rest' : ''}`}>
            <Pile count={left} material={material} />
            {(mode === 'built' || (mode === 'guided' && finished)) && <span className="mc-caption">rest: {left}</span>}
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
          {mode === 'guided' ? `Torens: ${towers} · Blokken over: ${left}` : `Blokken over: ${left}`}
          {mode === 'guided' && finished && towers > 0 && <><br /><strong>Er past geen toren meer bij. Wat over is, is de rest.</strong></>}
          {towers === 0 && <><br />Tik op ＋ 1 toren{big ? ' of ＋ 10 torens' : ''} om te bouwen.</>}
        </p>
      )}
      {mode === 'pile' && <p className="mc-status muted">Wil je bouwen? Kies Hint.</p>}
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
