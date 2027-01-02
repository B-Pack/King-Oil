import { soloSaveLimit } from '@king/protocol'
import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import {
  wellValue,
  bankruptcyMinimum,
  recoveryRollNeeded,
  baseInterestPercent,
  interestTier,
  interestStepPercent,
  maxInterestPercent,
  pipePrice,
  noSiteFee,
  capacity,
  fireLoss,
  bidStep,
  pipeRates,
  drillPrice,
  startingCash,
  bands,
} from '@king/config'
import type { Snapshot, Phase } from '@king/protocol'
import { guideData, lessons } from './assistance'
import { HelpPanel, type HelpPage } from './Help'
import { victoryLabel } from '@king/config'
import { now } from './session'
import './guide.css'
const cash = (v: number) => '$' + v.toLocaleString('en-US')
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
function chapters(room: Snapshot | null) {
  const data = guideData(room)
  const { c, plan, config, events, production } = data
  const cards = plan.cards
  const n = room ? Math.max(2, room.seats.length) : 4
  const depletion = cards.filter((card) => card.kind === 'depletion').length
  const fire = cards.filter((card) => card.kind === 'fire').length
  const current = [
    {
      title: 'Set up the table',
      text: [
        'Play from a phone or a desktop browser. In solo play, choose up to ' +
          (c.maxPlayers - 1) +
          ' computer opponents. Switch between the full 3D board and 2D controls at any time.',
        'Host a table for up to ' +
          c.maxPlayers +
          ' companies. Join by QR or code and tap Ready. The host or first person can start after everyone is connected and ready. In Pass & play, confirm each handoff privately.',
        'Sign in to keep up to ' +
          soloSaveLimit +
          ' unfinished solo games. Settings → Save & exit pauses play. Open Account & history to resume on any device or permanently close an unfinished save. Completing a game also frees its slot.',
        ...(!room?.solo && !room?.passPlay && !c.turnSeconds && !room?.inactivity
          ? [
              'On untimed multiplayer tables the first human to join is admin. In Settings, the admin can skip another human’s remaining turn. Required charges and fire losses still apply. Pending trades are cancelled. There is no inactivity fine. Bidding and planning windows cannot be skipped.',
            ]
          : []),
        'The spinner chooses the first buyer. Buy clockwise. Press Continue on your own device after each result. Computers confirm only their own results. Resume a disconnected seat in the same browser.',
        ...(!room?.passPlay
          ? [
              'Back after a disconnect or a break? On the same browser, open While you were away or choose While away in History. Tap a well or plot to find it on the board. My cash shows payments during your absence, even if older moves have left the log. Timers keep running. Return to your turn to confirm any pending result.',
            ]
          : []),
        cash(plan.supply) +
          ' total. With ' +
          n +
          ' companies taking ' +
          cash(c.startingCash) +
          ' each, the bank has ' +
          cash(plan.reserve) +
          ' before land sales.',
        'Drag the board to orbit, right-drag to pan, pinch or scroll to zoom and double-tap to focus. Use the camera bar to look straight down or reset.',
        ...((room?.plotCount ?? plan.plotCount) !== 18
          ? ['On an expanded board, open Overview above the property map or under Find land in 3D. Filter by company, My land or Unowned. Tap a plot or use the arrows to compare sites and pipelines. View plot moves your camera only. Timers keep running.',
             'Open Recent moves beside Overview to find changes since your last turn. On my land checks the plots you own now. Tap a changed plot to see its latest matching move, or use the arrows to step through moves. View well or View plot takes you there. Back to live shows the full board.',
             'Tap the gold new-move count to read incoming moves in order, or Latest to jump ahead. Follow live shows new matches automatically. Pick a plot or an older entry to stop following. Game timers keep running.']
          : []),
      ],
    },
    {
      title: 'Buying land',
      text: [
        'Choose a vacant property, check its price and confirm. Each original socket adds $1,000. Plot 2 has eight sites and costs $8,000. A shed marks ownership until the first drill.',
        'The highest unique starting price takes the first regular turn. If the highest price ties, check the next price. If no price is unique, the server draws among the highest bidders. Play clockwise.',
        cards.some((card) => card.purchase)
          ? 'On later turns a Wildcat may allow one more purchase. Skip it to end the turn. Privately negotiated sales are separate.'
          : 'No land sale cards in this deck. Negotiated sales and auctions are separate.',
      ],
    },
    {
      title: 'Taking a turn',
      text: [
        'Pay pipeline bills before drawing, even if you cannot drill. Future receipts never cancel a bill. Draw a Wildcat and collect the amount shown. ' +
          (fire ? 'Fire replaces the usual turn.' : ''),
        'Declare how many holes you will drill. Finish that commitment, then buy a property if the card allows it. End your turn when ready. If you have no open site, pay ' +
          cash(noSiteFee) +
          ' instead of drilling.',
        'No open sites? Review the warning and select Pay fine. ' + data.pacing,
        'A turn belongs to one company. A round gives every remaining company one turn. A one-circuit event counts the current turn, even when drawn mid-round.',
        ...(room?.config?.turnSeconds || room?.inactivity
          ? [
              'Other players can pause your timer without stopping play. A pending debt sale pauses it automatically. When the sale closes, your remaining time is restored.',
            ]
          : []),
        'Use Pipelines to compare receipts and bills before buying. The slider estimates payback from extra production without predicting discoveries. You may add eligible pipelines during your own turn, including after a strike. First finish mandatory payments and acknowledge the last result.',
      ],
    },
    {
      title: 'Drilling for oil',
      text: [
        'Declare at least one drill and at most the smaller of the card limit and your open sites. You may split the drills across properties. Pick each site after seeing the previous result. Check the highlighted site before you drill.',
        'Count bands above the rig. An oil strike gets a derrick. A dry hole gets a permanent cap. Used sites cannot be drilled again. You may risk drilling below $6,000. The bank charges the actual bill after the animation. You must still press Continue.',
        'The odds beside the board estimate the chance of finding oil at a random remaining site. They use all public discoveries, including wells later capped by fire. Easy and Medium have more deep oil. Hard · Original uses the supplied model.',
        'The underground model uses three simulated discs. All strikes count equally for royalties, even at different depths.',
      ],
    },
    {
      title: fire ? 'Wildcat and fire' : 'Wildcat',
      text: [
        'Draw from ' +
          cards.length +
          ' cards. ' +
          (c.reshuffle === 'each'
            ? 'Every card returns to the deck after each draw.'
            : 'Draw without replacement and reshuffle when empty.') +
          ' ' +
          production,
        ...(fire
          ? [
              'Fire (' +
                fire +
                ' in this deck) replaces normal play. Count your wells before losses. With none, lose none. Pick wells across any of your properties to cap permanently. Choose which unsupported pipelines to remove.',
              'After fire, skip drilling and the land purchase. End your turn once the losses are resolved.',
            ]
          : []),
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
            (n) =>
              n + (n === 6 ? '+' : '') + ' wells support ' + capacity(n) + (n === 4 ? ' line' : ' lines'),
          )
          .join('. ') +
          '. For one, two or three parallel lines, collect ' +
          pipeRates.slice(1).map(cash).join(', ') +
          ' respectively per well on the destination. Count each originating property separately.',
        'In Pipelines, choose From and To, then Preview in 3D. Compare the cost and extra payment, including any change to a negotiated rate. Other companies may already collect on the same plot. Planning is private and works between turns. Previewing a route never buys it.',
        'Money travels from the destination plot back to the owner of the line. In Bank, expand a pipeline payment and choose Trace payment. In History, choose Turn log or My cash. The map shows the recorded payment on today’s board, even if ownership or production has changed.',
        'At the start of a turn, one statement lists all pipeline payments from the destination owner to the source owners. Bills settle in order until one exceeds available cash. Review the remaining bills before selling land. Common ownership makes the line idle and worth $0 in payments. It reactivates if ownership separates. A retained idle line still scores.',
      ],
    },
    {
      title: 'Sales and bankruptcy',
      text: [
        'In Bank, switch between cash and net worth. Profit includes settled income and costs, excluding starting funds, gifts, loan principal and bankruptcy transfers. Return on investment (ROI) is profit divided by expenses. Open one of your plots in Properties for its payment history. Company costs such as surveys are separate.',
        'Contextual hints warn when reserves are low. They compare cash with current pipeline obligations, bank interest and a possible dry hole. A forecast does not reserve money. Actual bills still require attention even with hints off.',
        'Open Lot finances during bidding to review production paid to all past owners and your cash after the bid and one set of pipeline charges. The estimate ignores future receipts. The auction clock keeps running.',
        'During a bankruptcy auction, green figures show your total pipeline receipts and bills if you win, along with each change in income or cost. A higher bill means more money owed. During your turn, send a private offer to buy or sell a property. Include the wells, caps and pipelines. Use $500 increments. The other party can counter, accept or decline.',
        'If a bill exceeds your cash, sell land to raise funds. You still owe the bill. If you cannot pay, declare bankruptcy. Creditors receive nothing for the unpaid bill.',
        ...(c.finance
          ? [
              'Experimental finance · In Bank you can give money, offer an interest-free loan or borrow from the bank. An offer moves money only on acceptance. You can send help off-turn to a company in debt or recovery.',
              'Choose $500 increments up to bank stock. Bank interest starts at ' +
                baseInterestPercent +
                '% and increases by ' +
                interestStepPercent +
                ' point per additional ' +
                cash(interestTier) +
                ' tier, up to ' +
                maxInterestPercent +
                '%. The bank charges interest on outstanding principal before each draw turn. Repay principal separately. Loans count against net worth. Lenders count outstanding credit as an asset.',
              'Bankruptcy cancels loans on both sides. The bank adjusts your cash to ' +
                cash(bankruptcyMinimum) +
                ' subject to reserves. If play continues, watch after auction or use Bank to buy vacant land. A gift or accepted loan also brings you back next round. Roll ' +
                recoveryRollNeeded +
                ' or higher on a d20 for recovery credit, once per round.',
            ]
          : ['Remaining cash returns to the bank. Loans are disabled.']),
        ...(c.autoBid
          ? [
              'You can set your private maximum before your bid. Your first raise waits for your bidding turn.',
            ]
          : []),
        'Unless only one player remains, each lot opens at ' +
          cash(bidStep) +
          '. Bid one step or pass for this lot. The leader cannot raise their own bid. Each eligible person gets ' +
          c.auctionSeconds +
          ' seconds to bid before computers enter. The order repeats after raises. Pass or let time run out and you are out for that plot. Only the winner pays. Unbid land closes permanently.',
      ],
    },
    {
      title: 'Winning and scoring',
      text: [
        c.teamSize
          ? 'Only solvent teammates contribute. The last team with a solvent member wins. Bank exhaustion compares combined net worth.'
          : 'If every other player goes bankrupt, the last solvent company wins immediately. If the bank empties, stop after acknowledging the award and compare all solvent companies.',
        'Add cash, unpaid bank awards, printed land prices, ' +
          cash(wellValue) +
          ' per producing well and ' +
          cash(pipePrice) +
          ' per pipeline. When comparing totals, the highest score wins. Tied scores share the win.',
        'For example, $60,000 cash plus a $12,000 property, four wells, one line and a $2,000 unpaid award is $115,000. Unpaid awards add to the score without creating money.',
      ],
    },
    {
      title: 'Computer players',
      text: [
        'Company awards recognize production, cash, pipeline income, individual plot ROI, dry holes, fire losses, cash recovery and land acquisitions. Only the selected victory condition determines the winner.',
        'Easy chooses properties and sites at random and bids cautiously. Medium prefers larger plots and productive neighbours. Hard plans for bills, future royalties and rival pipelines.',
        'Personality also matters. Conservative companies keep more cash and look for a quick return. Aggressive companies bid higher and take longer bets. Strategic companies favour connected properties and weigh the extra income from parallel lines.',
        ...(c.refineries
          ? [
              'Computers compare refinery payback with pipeline earnings. Only newly covered wells count. They consider who benefits, the frequency of production cards and how long the bank is likely to last.',
            ]
          : []),
        'All three levels play with the information a person in that seat can see. You can send a private offer to a computer. Medium and Hard may counter.' +
          (c.computerOffers
            ? ' Computers can also start private negotiations at this table.'
            : ' Only people can start negotiations at this table.'),
        'Turn on Fast bots to shorten computer turns. Skip computers goes to the next human decision. Tap Review skipped moves from any tab, or choose Last computer skip in History. Moves lists board changes in play order. Tap a well or plot to see it on the current board. Use the arrows to step through changes. Turn log includes cards and payments. My cash shows what you received and paid during those computer turns. To include your own next turn and its bills, choose Since my last turn or All recent turns. Tap Map in History to outline changed properties in gold. Expand a turn and tap a plot number to inspect it on the current board. This does not submit a move. History never pauses a timer. Watch for the final 10 seconds on a timed turn. You still confirm your own results and the auction clock runs at the same speed. In solo play, tap Pause before a break to stop play and freeze any bidding deadline. At a shared table the host can pause.',
      ],
    },
  ]
  if (depletion)
    current[4].text.push(
      'Depletion (' +
        depletion +
        ' in this deck) pays $500 total even with zero wells. Drill one site. No land sale.',
    )
  if (events.length)
    current[4].text.push(
      'Resolve events marked Draw again before your next card. Press Continue, pay any outstanding bill and draw another Wildcat on this turn. Only Pipeline inspection ends the chain.',
      ...events,
    )
  current[7].text.unshift(
    victoryLabel(c) + '. Round and time limits settle after a full circuit, including related auctions.',
  )
  current.push({
    title: 'Table rules and settings',
    text: [
      ...config,
      ...(c.preset === 'classic'
        ? ['Original board, finite bank and printed card inventory.']
        : [
            'Expansion rules. Automatic size scales the original 18 properties by player count and density. Each group of 18 plots has independent underground rotations. Property prices, drilling costs and pipeline rates follow Classic rules.',
            'Tight, Classic, Generous and Abundant multiply the scaled money supply by 75%, 100%, 125% or 150%. A custom supply overrides the formula. Bank obligations stop at available cash. Unpaid awards count only at scoring.',
          ]),
    ],
  })
  const inventory = new Map<string, number>()
  for (const card of cards)
    if (card.kind === 'royalty') {
      const description =
        cash(card.rate) +
        ' per well · ' +
        card.max +
        ' drill maximum · ' +
        (card.purchase ? 'one optional purchase' : 'no purchase')
      inventory.set(description, (inventory.get(description) ?? 0) + 1)
    }
  current.push({
    title: 'Royalty card inventory',
    text: [...inventory]
      .map(([name, count]) => count + ' × ' + name)
      .concat([
        'A card with a higher maximum still requires a declaration. Any purchase permission applies after drilling.',
      ]),
  })
  current.push({
    title: 'FAQ and glossary',
    text: [
      'Does an expensive plot guarantee a strike? No. A socket is one drilling location. A cap permanently closes it. A producing well earns the same base royalty at every depth.',
      'When can I spend royalties? Only after settlement. An obligation is a bill you owe. A royalty is a payment triggered by a Wildcat or a pipeline. A lot is one property offered at auction.',
      'Why did a line stop earning? Both plots may now have the same owner. The connection stays idle until ownership separates.',
      'Can I read help off turn? Yes. Inspect your holdings, review Bank and follow the active company. Opening help never pauses a running clock.',
      'What is net worth? Cash plus scored assets. A bank shortfall adds unpaid entitlements to the final comparison.',
    ],
  })
  for (const entry of lessons(room))
    current.push({ title: entry.title, text: [...entry.text, 'Tip · ' + entry.tip] })
  return current
}
function Diagram({ page, room, title }: { page: number; room: Snapshot | null; title: string }) {
  const stacks = (n: number) =>
    Array.from({ length: n }, (_, i) => <circle key={i} cx={31 + i * 25} cy={32} r="7" fill="currentColor" />)
  return (
    <svg viewBox="0 0 320 98" role="img" aria-label={title + ' example'} textAnchor="middle">
      {page === 0 && (
        <>
          {Array.from({ length: room ? Math.max(room.seats.length, 2) : 4 }, (_, i) => i).map((i) => (
            <g
              key={i}
              transform={
                room && room.seats.length > 4
                  ? 'translate(' + (7 + (i % 6) * 52) + ' ' + (3 + Math.floor(i / 6) * 32) + ') scale(.66)'
                  : 'translate(' + (10 + i * 76) + ' 12)'
              }
            >
              <rect width="69" height="45" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
              <text x="35" y="18">
                SEAT {i + 1}
              </text>
              <text x="35" y="36">
                {cash(room?.config?.startingCash ?? startingCash)}
              </text>
            </g>
          ))}
          <text x="160" y="83">
            {room
              ? room.seats.length + ' SEATED · ' + cash(guideData(room).plan.reserve) + ' RESERVE'
              : 'BANK · $372,000 LEFT'}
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
export function Guide({
  room,
  close,
  initial = 'book',
}: {
  room: Snapshot | null
  close: () => void
  initial?: HelpPage
}) {
  const topics = chapters(room)
  const [tab, select] = useState<HelpPage>(typeof initial === 'number' ? 'book' : initial)
  const active =
    room?.hold?.kind === 'card'
      ? 4
      : room?.hold?.kind === 'payment'
        ? room.hold.fromPlot
          ? 5
          : 6
        : room?.offer
          ? 6
          : context[room?.phase ?? 'lobby']
  const [requestedPage, setPage] = useState(typeof initial === 'number' ? initial : active)
  const page = topics[requestedPage] ? requestedPage : active
  const [search, setSearch] = useState('')
  function open(i: HelpPage) {
    select(typeof i === 'number' ? 'book' : i)
    setPage(typeof i === 'number' ? i : active)
    setSearch('')
    document.querySelector('.sheet')?.scrollTo(0, 0)
  }
  const visible = topics
    .map((t, i) => ({ ...t, i }))
    .filter((t) => [t.title, ...t.text].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  return (
    <div className="book">
      {room?.auction && !room.hold && <BidAlert room={room} close={close} />}
      {(room?.idleDeadline || room?.endsAt || room?.planUntil) && (
        <p className="ko-clock">
          {room.paused
            ? 'Game paused.'
            : room.idlePausedAt !== undefined
              ? 'Turn timer paused. Reading does not stop the match clock.'
              : 'The game clock keeps running while you read.'}
        </p>
      )}
      {room?.debt && (
        <p role="status" className="ko-clock">
          Payment due · {cash(room.debt.amount)}
        </p>
      )}
      <div className="ko-tabs">
        {(
          [
            ['book', 'Rulebook'],
            ['quick', 'Quick start'],
            ['reference', 'Quick reference'],
            ['tips', 'Strategy'],
            ['assistance', 'Assistance'],
          ] as const
        ).map(([v, name]) => (
          <button key={v} aria-pressed={tab === v} onClick={() => open(v)}>
            {name}
          </button>
        ))}
      </div>
      {tab !== 'book' ? (
        <HelpPanel {...{ room, tab, open, close }} />
      ) : (
        <>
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
            {page < 9 && (page !== 4 || guideData(room).plan.cards.some((c) => c.kind === 'fire')) && (
              <Diagram page={page} room={room} title={topics[page].title} />
            )}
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
        </>
      )}
    </div>
  )
}
