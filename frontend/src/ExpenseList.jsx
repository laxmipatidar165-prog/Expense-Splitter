import { useState, useEffect } from 'react'
import { supabase } from './supabase'
import { formatRupees } from './splits'

function ExpenseList({ groupId, members, refresh }) {
  const [expenses, setExpenses] = useState([])
  const [message, setMessage] = useState('')

  useEffect(() => {
    let ignore = false

    async function load() {
      const { data, error } = await supabase
        .from('expenses')
        .select('id, description, amount_paise, paid_by, split_type, created_at')
        .eq('group_id', groupId)
        .order('created_at', { ascending: false })
      if (ignore) return
      if (error) setMessage(error.message)
      else setExpenses(data)
    }

    load()
    return () => {
      ignore = true
    }
  }, [groupId, refresh])

  function nameOf(id) {
    const m = members.find((x) => x.id === id)
    return m ? m.email : 'Unknown'
  }

  return (
    <div>
      <h3>Expenses</h3>
      {expenses.length === 0 && <p>No expenses yet.</p>}
      <ul>
        {expenses.map((e) => (
          <li key={e.id}>
            <strong>{e.description}</strong>: ₹{formatRupees(e.amount_paise)}
            <br />
            paid by {nameOf(e.paid_by)} on{' '}
            {new Date(e.created_at).toLocaleDateString('en-IN')} ({e.split_type})
          </li>
        ))}
      </ul>
      <p>{message}</p>
    </div>
  )
}

export default ExpenseList