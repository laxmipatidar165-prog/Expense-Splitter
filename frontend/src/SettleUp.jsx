import { useState } from 'react'
import { supabase } from './supabase'
import { simplifyDebts } from './settleMath'
import { formatRupees } from './splits'

function SettleUp({ net, members, userId, groupId, onRecorded }) {
  const [message, setMessage] = useState('')
  const transfers = simplifyDebts(net)

  function nameOf(id) {
    const m = members.find((x) => x.id === id)
    return m ? m.email : 'Unknown'
  }

  async function handleRecord(t) {
    const sure = window.confirm(
      nameOf(t.from) + ' paid ' + nameOf(t.to) + ' ₹' + formatRupees(t.amount_paise) + '?'
    )
    if (!sure) return
    const { error } = await supabase.rpc('record_settlement', {
      gid: groupId,
      payer_id: t.from,
      receiver_id: t.to,
      amount: t.amount_paise,
    })
    if (error) {
      setMessage(error.message)
    } else {
      setMessage('Payment recorded!')
      onRecorded()
    }
  }

  return (
    <div>
      <h3>Settle up</h3>
      {transfers.length === 0 && <p>Everyone is settled up.</p>}
      <ul>
        {transfers.map((t) => (
          <li key={t.from + t.to}>
            {nameOf(t.from)} pays {nameOf(t.to)} ₹{formatRupees(t.amount_paise)}
            {(t.from === userId || t.to === userId) && (
              <button onClick={() => handleRecord(t)}>Record payment</button>
            )}
          </li>
        ))}
      </ul>
      <p>{message}</p>
    </div>
  )
}

export default SettleUp