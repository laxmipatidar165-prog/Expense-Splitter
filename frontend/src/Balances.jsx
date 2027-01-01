import { useState, useEffect } from 'react'
import { supabase } from './supabase'
import { computeBalances } from './balanceMath'
import { formatRupees } from './splits'
import SettleUp from './SettleUp'

function Balances({ groupId, members, userId, refresh }) {
  const [net, setNet] = useState({})
  const [message, setMessage] = useState('')
  const [localRefresh, setLocalRefresh] = useState(0)

  useEffect(() => {
    let ignore = false

    async function load() {
      const [exp, set] = await Promise.all([
        supabase
          .from('expenses')
          .select('paid_by, amount_paise, expense_splits(user_id, share_paise)')
          .eq('group_id', groupId),
        supabase
          .from('settlements')
          .select('from_user, to_user, amount_paise')
          .eq('group_id', groupId),
      ])
      if (ignore) return
      if (exp.error || set.error) {
        setMessage((exp.error || set.error).message)
        return
      }
      setMessage('')
      setNet(computeBalances(exp.data, members.map((m) => m.id), set.data))
    }

    load()
    return () => {
      ignore = true
    }
  }, [groupId, members, refresh, localRefresh])

  return (
    <div>
      <h3>Balances</h3>
      <ul>
               {members.map((m) => {
          const b = net[m.id] ?? 0
          let text = 'settled up'
          let cls = 'muted'
          if (b > 0) {
            text = 'is owed ₹' + formatRupees(b)
            cls = 'owed'
          }
          if (b < 0) {
            text = 'owes ₹' + formatRupees(-b)
            cls = 'owes'
          }
          return (
            <li key={m.id}>
              {m.email}: <span className={cls}>{text}</span>
            </li>
          )
        })}
      </ul>
      <p>{message}</p>

      <SettleUp
        net={net}
        members={members}
        userId={userId}
        groupId={groupId}
        onRecorded={() => setLocalRefresh((r) => r + 1)}
      />
    </div>
  )
}

export default Balances