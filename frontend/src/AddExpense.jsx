import { useState } from 'react'
import { supabase } from './supabase'
import { toPaise, splitEqual, splitExact, splitPercentage } from './splits'

function AddExpense({ groupId, members, userId,onAdded }) {
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [paidBy, setPaidBy] = useState(userId)
  const [splitType, setSplitType] = useState('equal')
  const [excluded, setExcluded] = useState({})
  const [values, setValues] = useState({})
  const [message, setMessage] = useState('')

  function toggle(id) {
    setExcluded((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  function setValue(id, text) {
    setValues((prev) => ({ ...prev, [id]: text }))
  }

  async function handleSubmit() {
    setMessage('')
    const total = toPaise(amount)
    if (!description.trim()) return setMessage('Enter a description')
    if (!total) return setMessage('Enter a valid amount, like 250 or 99.50')

    let splits
    try {
      if (splitType === 'equal') {
        const ids = members.filter((m) => !excluded[m.id]).map((m) => m.id)
        if (ids.length === 0) return setMessage('Select at least one person')
        splits = splitEqual(total, ids)
      } else {
        const entries = []
        for (const m of members) {
          const text = (values[m.id] ?? '').trim()
          if (text === '') continue
          const number = toPaise(text)
          if (number === null) return setMessage('Invalid number for ' + m.email)
          entries.push({ user_id: m.id, number })
        }
        if (entries.length === 0) return setMessage('Fill in at least one person')

        if (splitType === 'exact') {
          splits = splitExact(
            total,
            entries.map((e) => ({ user_id: e.user_id, share_paise: e.number }))
          )
        } else {
          splits = splitPercentage(
            total,
            entries.map((e) => ({ user_id: e.user_id, hundredths: e.number }))
          )
        }
      }
    } catch (err) {
      return setMessage(err.message)
    }

    const { error } = await supabase.rpc('add_expense', {
      gid: groupId,
      payer: paidBy,
      descr: description,
      total,
      stype: splitType,
      splits,
    })

    if (error) {
      setMessage(error.message)
    } else {
      setDescription('')
      setAmount('')
      setValues({})
      setExcluded({})
      setMessage('Expense added!')
      onAdded()
    }
  }

  return (
    <div>
      <h3>Add expense</h3>
      <input
        placeholder="What was it for?"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <input
        placeholder="Amount in ₹"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      <br />

      <label>
        Paid by:{' '}
        <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.email}
            </option>
          ))}
        </select>
      </label>
      <br />

      <label>
        Split:{' '}
        <select value={splitType} onChange={(e) => setSplitType(e.target.value)}>
          <option value="equal">Equally</option>
          <option value="exact">Exact amounts</option>
          <option value="percentage">Percentages</option>
        </select>
      </label>

      {splitType === 'equal' && (
        <ul>
          {members.map((m) => (
            <li key={m.id}>
              <label>
                <input
                  type="checkbox"
                  checked={!excluded[m.id]}
                  onChange={() => toggle(m.id)}
                />{' '}
                {m.email}
              </label>
            </li>
          ))}
        </ul>
      )}

      {splitType !== 'equal' && (
        <ul>
          {members.map((m) => (
            <li key={m.id}>
              {m.email}{' '}
              <input
                placeholder={splitType === 'exact' ? '₹ amount' : '% share'}
                value={values[m.id] ?? ''}
                onChange={(e) => setValue(m.id, e.target.value)}
              />
            </li>
          ))}
        </ul>
      )}

      <button onClick={handleSubmit}>Save expense</button>
      <p>{message}</p>
    </div>
  )
}

export default AddExpense