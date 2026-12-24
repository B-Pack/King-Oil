import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import {
  wellValue,
  pipePrice,
  noSiteFee,
  capacity,
  fireLoss,
  bidStep,
  pipeRates,
  drillPrice,
  supply,
  startingCash,
  inventory,
  bands,
} from '@king/config'
import type { Snapshot, Phase } from '@king/protocol'
import { now } from './session'
import './guide.css'
const cash = (v: number) => '$' + v.toLocaleString('en-US')
const topics = [
  {
    title: 'Set up the table',
    text: [
      'Choose Play solo to face one to three computers on this device. Pick a level for each opponent. On a small screen, tap 3D to explore the board and Back to controls to play.',
      'For a shared table, choose Host game. Friends join by QR or room code and tap Ready. Add computers to any open seats, up to four players in total. The host or first human to join can start once every person is ready and connected.',
      'The spinner chooses the first buyer. Buy clockwise. Press Continue on your own device after each result. Computers confirm only their own results. Resume a disconnected seat in the same browser.',
      'The bank starts with ' +
        cash(supply) +
        '. Give each player ' +
        cash(startingCash) +
        '. With four players the bank keeps ' +
        cash(supply - 4 * startingCash) +
        '.',
      'Drag the board to orbit, right-drag to pan, pinch or scroll to zoom and double-tap to focus. Use the camera bar to look straight down or reset.',
    ],
  },
  {
    title: 'Buying land',
    text: [
      'Choose a vacant property, check its price and confirm. Each original socket adds $1,000. Plot 2 has eight sites and costs $8,000. A shed marks ownership until the first drill.',
      'The highest unique starting price takes the first regular turn. If the highest price ties, check the next price. If no price is unique, the server draws among the highest bidders. Play clockwise.',
      'On later turns a Wildcat may allow one more purchase. Skip it to end the turn. Privately negotiated sales are separate.',
    ],
  },
  {
    title: 'Taking a turn',
    text: [
      'Pay pipeline bills before drawing, even if you cannot drill. Future receipts never cancel a bill. Draw a Wildcat and collect the amount shown. Fire replaces the usual turn.',
      'Declare how many holes you will drill. Finish that commitment, then buy a property if the card allows it. End your turn when ready. If you have no open site, pay ' +
        cash(noSiteFee) +
        ' instead of drilling.',
      'If there are no open sites, review the warning and tap Pay fine. With the optional five-minute limit, inaction on your turn costs $10,000 and forfeits the turn. Any player at a timed table can pause the clock.',
      'You may add eligible pipelines during your own turn, including after a strike. First finish mandatory payments and acknowledge the last result.',
    ],
  },
  {
    title: 'Drilling for oil',
    text: [
      'Declare at least one drill and at most the smaller of the card limit and your open sites. You may split the drills across properties. Pick each site after seeing the previous result. Check the highlighted site before you drill.',
      'Count bands above the rig. An oil strike gets a derrick. A dry hole gets a permanent cap. Used sites cannot be drilled again. You may risk drilling below $6,000. You owe only the actual bill.',
      'The odds beside the board estimate the chance of finding oil at a random remaining site. They use all public discoveries, including wells later capped by fire. Easy and Medium have more deep oil. Hard · Original uses the supplied model.',
      'The underground model uses three simulated discs. All strikes count equally for royalties, even at different depths.',
    ],
  },
  {
    title: 'Wildcat and fire',
    text: [
      'Draw from ' +
        inventory.length +
        ' cards without replacement. The deck reshuffles when empty. The 25 royalty cards pay the rate for every producing well you own. Five depletion cards pay $500 total, even with zero wells, then allow one drill and no purchase.',
      'The two fire cards replace normal play. Count your wells before losses. With none, lose none. Pick wells across any of your properties to cap permanently. Choose which unsupported pipelines to remove.',
      'After fire, skip drilling and the land purchase. End your turn once the losses are resolved.',
    ],
  },
  {
    title: 'Pipelines',
    text: [
      'Spend ' +
        cash(pipePrice) +
        ' per line from a producing property into a neighbour owned by another player. A common edge is required. Corner contacts and reverse routes do not qualify.',
      [4, 5, 6]
        .map(
          (n) => n + (n === 6 ? '+' : '') + ' wells support ' + capacity(n) + (n === 4 ? ' line' : ' lines'),
        )
        .join('. ') +
        '. For one, two or three parallel lines, collect ' +
        pipeRates.slice(1).map(cash).join(', ') +
        ' respectively per well on the destination. Count each originating property separately.',
      'Start-of-turn payments are due from the destination owner to the source owner. Common ownership makes the line idle and worth $0 in payments. It reactivates if ownership separates. A retained idle line still scores.',
    ],
  },
  {
    title: 'Sales and bankruptcy',
    text: [
      'During your turn, send a private offer to buy or sell a property. Include the wells, caps and pipelines. Use $500 increments. The other party can counter, accept or decline. There are no loans or mortgages.',
      'If a bill exceeds your cash, sell land to raise funds. You still owe the bill. If you cannot pay, declare bankruptcy. Your remaining cash goes to the bank. Creditors receive nothing for the unpaid bill.',
      'Unless only one player remains, each lot opens at ' +
        cash(bidStep) +
        '. Bid one step or pass for this lot. The leader cannot raise their own bid. Each eligible person gets 15 seconds to bid before computers enter. The order repeats after raises. Pass or let time run out and you are out for that plot. Only the winner pays. Unbid land closes permanently.',
    ],
  },
  {
    title: 'Winning and scoring',
    text: [
      'If every other player goes bankrupt, the last solvent company wins immediately. If the bank empties, stop after acknowledging the award and compare all solvent companies.',
      'Add cash, unpaid bank awards, printed land prices, ' +
        cash(wellValue) +
        ' per producing well and ' +
        cash(pipePrice) +
        ' per pipeline. The highest total wins. Tied scores share the win.',
      'For example, $60,000 cash plus a $12,000 property, four wells, one line and a $2,000 unpaid award is $115,000. Unpaid awards add to the score without creating money.',
    ],
  },
  {
    title: 'Computer players',
    text: [
      'Easy chooses properties and sites at random and bids cautiously. Medium prefers larger plots and productive neighbours. Hard plans for bills, future royalties and rival pipelines.',
      'All three levels play with the information a person in that seat can see. You can send a private offer to a computer. Medium and Hard may counter. Computers never start a negotiation.',
      'Turn on Fast bots to shorten computer turns. Skip computers goes to the next human decision. Open Turn history to review the action. You still confirm your own results and the auction clock runs at the same speed. In solo play, tap Pause before a break to stop play and freeze any bidding deadline. At a shared table the host can pause.',
    ],
  },
]
const context: Record<Phase, number> = {
  lobby: 0,
  land: 1,
  draw: 2,
  declare: 3,
  drill: 3,
  purchase: 1,
  end: 2,
  fire: 4,
  removePipes: 4,
  debt: 6,
  fine: 2,
  auction: 6,
  finished: 7,
}
function Diagram({ page }: { page: number }) {
  const stacks = (n: number) =>
    Array.from({ length: n }, (_, i) => <circle key={i} cx={31 + i * 25} cy={32} r="7" fill="currentColor" />)
  return (
    <svg viewBox="0 0 320 98" role="img" aria-label={topics[page].title + ' example'} textAnchor="middle">
      {page === 0 && (
        <>
          {[0, 1, 2, 3].map((i) => (
            <g key={i} transform={'translate(' + (10 + i * 76) + ' 12)'}>
              <rect width="69" height="45" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
              <text x="35" y="18">
                SEAT {i + 1}
              </text>
              <text x="35" y="36">
                $80,000
              </text>
            </g>
          ))}
          <text x="160" y="83">
            BANK · $372,000 LEFT
          </text>
        </>
      )}
      {page === 1 && (
        <>
          <rect x="12" y="10" width="213" height="44" fill="none" stroke="currentColor" strokeWidth="2" />
          {stacks(8)}
          <text x="269" y="38">
            $8,000
          </text>
          <text x="58" y="82">
            ● OPEN
          </text>
          <text x="160" y="82">
            ▲ PRODUCING
          </text>
          <text x="266" y="82">
            ⊗ CAPPED
          </text>
        </>
      )}
      {page === 2 && (
        <>
          {['Pay pipes', 'Draw', 'Collect', 'Declare', 'Drill', 'Land?'].map((v, i) => (
            <g
              key={v}
              transform={'translate(' + ((i % 3) * 103 + 12) + ' ' + (Math.floor(i / 3) * 44 + 8) + ')'}
            >
              <rect width="91" height="36" rx="4" fill="none" stroke="currentColor" />
              <text x="45" y="23">
                {i + 1} · {v}
              </text>
            </g>
          ))}
        </>
      )}
      {page === 3 &&
        Object.entries(bands).map(([name, n], i) => (
          <g key={name} transform={'translate(' + (i * 78 + 41) + ' 9)'}>
            {['#245ca8', '#ba3827', '#e3a121'].map((c, j) => (
              <rect key={c} x="-10" y={j * 14} width="20" height="13" fill={j < n ? c : '#c5b99f'} />
            ))}
            <text y="61">{name}</text>
            <text y="79">{cash(drillPrice[name as keyof typeof drillPrice])}</text>
          </g>
        ))}
      {page === 4 && (
        <>
          <text x="160" y="22">
            ROYALTY → DRILL → PROPERTY
          </text>
          {['1–5', '6–10', '11+'].map((r, i) => (
            <g key={r}>
              <text x={57 + 103 * i} y="52">
                {r} wells
              </text>
              <text x={57 + 103 * i} y="76">
                Cap {fireLoss(5 * i + 1)}
              </text>
            </g>
          ))}
        </>
      )}
      {page === 5 && (
        <>
          <path d="M10 10H310V61H10Z M160 10V61" stroke="currentColor" fill="none" strokeWidth="2" />
          {stacks(5)}
          <path d="M142 28h36M142 42h36" stroke="#b43924" strokeWidth="7" />
          <g transform="translate(186 0)">{stacks(3)}</g>
          <text x="160" y="85">
            2 LINES × 3 WELLS · $9,000 DUE
          </text>
        </>
      )}
      {page === 6 && (
        <>
          <text x="160" y="31">
            PRIVATE · ASK $14,000 → ACCEPT
          </text>
          <path d="M24 48H296" stroke="currentColor" />
          <text x="160" y="74">
            AUCTION · $500 → $1,000 → SOLD
          </text>
        </>
      )}
      {page === 7 && (
        <>
          {[60, 12, 16, 25, 2].map((n, i) => (
            <rect
              key={n}
              x={16 + [0, 60, 72, 88, 113][i] * 2.5}
              y="17"
              height="26"
              width={n * 2.5}
              fill={['#244f70', '#b8aa79', '#bc4522', '#215443', '#b57512'][i]}
            />
          ))}
          <text x="160" y="72">
            60 + 12 + 16 + 25 + 2 = $115K
          </text>
        </>
      )}
      {page === 8 && (
        <>
          {['YOU', 'EASY', 'MEDIUM', 'HARD'].map((level, i) => (
            <g key={level} transform={'translate(' + (41 + 79 * i) + ' 26)'}>
              <circle
                r="14"
                fill={['#b43924', '#faf4d9', '#edb61d', '#2464ac'][i]}
                stroke="currentColor"
                strokeWidth="2"
              />
              <text y="37">{level}</text>
            </g>
          ))}
          <text x="160" y="91">
            ONE SOLO TABLE
          </text>
        </>
      )}
    </svg>
  )
}
function BidAlert({ room, close }: { room: Snapshot; close: () => void }) {
  const [, set] = useState(0)
  useEffect(() => {
    const id = setInterval(() => set((v) => v + 1), 500)
    return () => clearInterval(id)
  }, [])
  const a = room.auction!
  return (
    <button className="auction-alert" onClick={close}>
      Plot {a.lots[a.index]} ·{' '}
      {room.paused ? 'Paused' : Math.max(0, Math.ceil((a.deadline - now()) / 1000)) + 's'} · Next{' '}
      {cash(a.bid + bidStep)} · Return to auction
    </button>
  )
}
export function Guide({ room, close }: { room: Snapshot | null; close: () => void }) {
  const active =
    room?.hold?.kind === 'card'
      ? 4
      : room?.hold?.kind === 'payment'
        ? 5
        : room?.offer
          ? 6
          : context[room?.phase ?? 'lobby']
  const [page, setPage] = useState(active)
  const [search, setSearch] = useState('')
  function open(i: number) {
    setPage(i)
    setSearch('')
    document.querySelector('.sheet')?.scrollTo(0, 0)
  }
  const visible = topics
    .map((t, i) => ({ ...t, i }))
    .filter((t) => [t.title, ...t.text].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  return (
    <div className="book">
      {room?.auction && !room.hold && <BidAlert room={room} close={close} />}
      <label>
        <Search size={18} />
        <input
          type="search"
          aria-label="Search rules"
          placeholder="Search the rulebook"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <div className="chapters">
        {visible.map((t) => (
          <button key={t.i} aria-current={t.i === page ? 'page' : undefined} onClick={() => open(t.i)}>
            {t.i + 1} · {t.title}
          </button>
        ))}
        {!visible.length && <p>No matching topic.</p>}
      </div>
      <article>
        <h3>{topics[page].title}</h3>
        <Diagram page={page} />
        {topics[page].text.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </article>
      <nav aria-label="Rulebook pages">
        <button disabled={page === 0} onClick={() => open(page - 1)}>
          <ChevronLeft size={16} /> Previous
        </button>
        <button onClick={() => open(active)}>
          {active === page ? page + 1 + ' / ' + topics.length : 'Current turn'}
        </button>
        <button disabled={page === topics.length - 1} onClick={() => open(page + 1)}>
          Next <ChevronRight size={16} />
        </button>
      </nav>
    </div>
  )
}
