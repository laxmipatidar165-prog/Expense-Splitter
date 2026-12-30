export function simplifyDebts(net) {
  const debtors = []
  const creditors = []
  for (const [id, amount] of Object.entries(net)) {
    if (amount < 0) debtors.push({ id, amount: -amount })
    if (amount > 0) creditors.push({ id, amount })
  }

  const transfers = []
  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort((a, b) => b.amount - a.amount)
    creditors.sort((a, b) => b.amount - a.amount)

    const d = debtors[0]
    const c = creditors[0]
    const pay = Math.min(d.amount, c.amount)

    transfers.push({ from: d.id, to: c.id, amount_paise: pay })
    d.amount -= pay
    c.amount -= pay

    if (d.amount === 0) debtors.shift()
    if (c.amount === 0) creditors.shift()
  }
  return transfers
}