export function computeBalances(expenses, memberIds, settlements = []) {
  const net = {}
  for (const id of memberIds) net[id] = 0

  for (const e of expenses) {
    net[e.paid_by] = (net[e.paid_by] ?? 0) + e.amount_paise
    for (const s of e.expense_splits) {
      net[s.user_id] = (net[s.user_id] ?? 0) - s.share_paise
    }
  }

  for (const s of settlements) {
    net[s.from_user] = (net[s.from_user] ?? 0) + s.amount_paise
    net[s.to_user] = (net[s.to_user] ?? 0) - s.amount_paise
  }
  return net
}