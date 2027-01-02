import type { Category, LedgerRow } from '@king/protocol'

type Flow = { plot: number; turn: number; amount: number; category: Category }

// Assign each transaction to the property on this company's side of the line.
// Portfolio trades have one indivisible price. Surveys are company expenses
// even if the company never buys the land. Neither is a direct plot posting.
export function propertyFlows(
  ledger: readonly Pick<LedgerRow, 'category' | 'amount' | 'plot' | 'fromPlot' | 'turn'>[],
  production: readonly Omit<Flow, 'category'>[],
): Flow[] {
  const result: Flow[] = []
  for (const row of ledger) {
    const { category, turn, amount } = row
    let plot
    switch (category) {
      case 'land':
      case 'auction':
      case 'trade':
      case 'drill':
      case 'refinery':
        plot = row.plot
        break
      case 'pipeline':
        plot = row.fromPlot
        break
      case 'payment':
      case 'contract':
        plot = amount > 0 ? row.fromPlot : row.plot
        break
    }
    if (plot) result.push({ plot, turn, amount, category })
  }
  // The bank posts one royalty per draw. Use the actual per-plot split
  // instead of counting the single posting again.
  for (const { plot, turn, amount } of production) result.push({ plot, turn, amount, category: 'royalty' })
  return result
}
