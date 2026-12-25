export function toPaise(text) {
  const clean = String(text).trim()
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null
  const [rupees, paise = ''] = clean.split('.')
  return Number(rupees) * 100 + Number(paise.padEnd(2, '0'))
}


export function formatRupees(paise) {
  return (paise / 100).toFixed(2)
}

export function splitEqual(total, userIds) {
  const n = userIds.length
  const base = Math.floor(total / n)
  const leftover = total % n
  return userIds.map((id, index) => ({
    user_id: id,
    share_paise: base + (index < leftover ? 1 : 0),
  }))
}


export function splitExact(total, entries) {
  const sum = entries.reduce((s, e) => s + e.share_paise, 0)
  if (sum !== total) {
    throw new Error('Amounts must add up to the total')
  }
  return entries
}

export function splitPercentage(total, entries) {
  const pctSum = entries.reduce((s, e) => s + e.hundredths, 0)
  if (pctSum !== 10000) {
    throw new Error('Percentages must add up to 100')
  }

  const shares = entries.map((e) => ({
    user_id: e.user_id,
    share_paise: Math.floor((total * e.hundredths) / 10000),
    remainder: (total * e.hundredths) % 10000,
  }))

  const assigned = shares.reduce((s, x) => s + x.share_paise, 0)
  let leftover = total - assigned

  const order = [...shares.keys()].sort(
    (a, b) => shares[b].remainder - shares[a].remainder
  )
  for (const i of order) {
    if (leftover === 0) break
    shares[i].share_paise += 1
    leftover -= 1
  }

  return shares.map(({ user_id, share_paise }) => ({ user_id, share_paise }))
}