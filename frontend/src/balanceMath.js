export function computeBalances(expenses, memberIds) {
  const net = {}
  for (const id of memberIds) net[id] = 0

  for (const e of expenses) {
    net[e.paid_by] = (net[e.paid_by] ?? 0) + e.amount_paise
    for (const s of e.expense_splits) {
      net[s.user_id] = (net[s.user_id] ?? 0) - s.share_paise
    }
  }
  return net
}