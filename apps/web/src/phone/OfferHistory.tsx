import { LockKeyhole } from 'lucide-react'
import type { OfferReceipt, Snapshot } from '@king/protocol'
import { money, player } from './shared'

const outcomes: Record<OfferReceipt['result'], string> = {
  agreed: 'Agreed',
  declined: 'You declined',
  refused: 'Computer declined',
  withdrawn: 'You withdrew',
  expired: 'Expired',
}

function Prices({ prices }: { prices: OfferReceipt['prices'] }) {
  return (
    <ol className="ph-price-path" aria-label="Price history">
      {prices.map(({ step, amount }) => (
        <li key={step}>
          <small>{step === 'opening' ? 'Opening' : step === 'counter' ? 'Your counter' : 'Final'}</small>
          <b>{money(amount)}</b>
        </li>
      ))}
    </ol>
  )
}

export function LivePrices({ room }: { room: Snapshot }) {
  const prices = room.offerInbox?.prices
  return prices && prices.length > 1 ? <Prices prices={prices} /> : null
}

export function OfferHistory({ room }: { room: Snapshot }) {
  const inbox = room.offerInbox
  if (!inbox || !room.seats.some((s) => s.bot)) return null
  return (
    <details className="ph-summary ph-receipts" data-testid="offer-history">
      <summary>
        <LockKeyhole aria-hidden size={15} /> Computer offers · {inbox.receipts.length}
      </summary>
      <small>Your last eight offers. Counters stay private. Completed deals appear in the public log.</small>
      {inbox.receipts.map((receipt) => {
        const { turn, round, computer, plot, routeTo, kind, result, prices } = receipt
        const agreed = result === 'agreed'
        const subject =
          kind === 'discount'
            ? 'Pipeline ' + plot + ' → ' + routeTo
            : (kind === 'buy' ? 'Buy plot ' : 'Sell plot ') + plot
        return (
          <article key={turn}>
            <small>
              Round {round} · {player(room, computer)?.name}
            </small>
            <div>
              <b>{subject}</b>
              <strong className={agreed ? 'ph-gain' : ''}>{outcomes[result]}</strong>
            </div>
            <Prices prices={prices} />
            <small>
              {agreed
                ? (kind === 'buy' ? 'You paid ' : 'You received ') +
                  money(prices[prices.length - 1].amount) +
                  (kind === 'discount' ? ' upfront.' : '.')
                : 'No payment or transfer.'}
            </small>
          </article>
        )
      })}
    </details>
  )
}
