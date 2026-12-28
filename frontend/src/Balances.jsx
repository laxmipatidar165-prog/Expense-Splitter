import { useState, useEffect } from 'react'
import { supabase } from './supabase'
import { computeBalances } from './balanceMath'
import { formatRupees } from './splits'

function Balances({ groupId, members, refresh }) {
  const [balances, setBalances] = useState({})
  const [message, setMessage] = useState('')

  useEffect(() => {
    let ignore = false

    async function load() {
      const { data, error } = await supabase
        .from('expenses')
        .select('paid_by, amount_paise, expense_splits(user_id, share_paise)')
        .eq('group_id', groupId)
      if (ignore) return
      if (error) {
        setMessage(error.message)
        return
      }
      setMessage('')
      setBalances(computeBalances(data, members.map((m) => m.id)))
    }

    load()
    return () => {
      ignore = true
    }
  }, [groupId, members, refresh])

  return (
    <div>
      <h3>Balances</h3>
      <ul>
        {members.map((m) => {
          const b = balances[m.id] ?? 0
          let text = 'settled up'
          if (b > 0) text = 'is owed ₹' + formatRupees(b)
          if (b < 0) text = 'owes ₹' + formatRupees(-b)
          return (
            <li key={m.id}>
              {m.email}: {text}
            </li>
          )
        })}
      </ul>
      <p>{message}</p>
    </div>
  )
}

export default Balances