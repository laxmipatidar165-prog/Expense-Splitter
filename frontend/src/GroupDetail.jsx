import { useState, useEffect } from 'react'
import { supabase } from './supabase'
import AddExpense from './AddExpense'
import ExpenseList from './ExpenseList'
import Balances from './Balances'

function GroupDetail({ group, userId, onBack }) {
  const [members, setMembers] = useState([])
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [expenseRefresh, setExpenseRefresh] = useState(0)
  const [editing, setEditing] = useState(null)

  useEffect(() => {
    let ignore = false

    async function load() {
      const { data: rows, error } = await supabase
        .from('group_members')
        .select('user_id')
        .eq('group_id', group.id)
      if (ignore) return
      if (error) {
        setMessage(error.message)
        return
      }
      const ids = rows.map((r) => r.user_id)
      const { data: people, error: error2 } = await supabase
        .from('profiles')
        .select('id, email')
        .in('id', ids)
      if (ignore) return
      if (error2) setMessage(error2.message)
      else setMembers(people)
    }

    load()
    return () => {
      ignore = true
    }
  }, [group.id, refresh])

  async function handleAddMember() {
    if (!email.trim()) return
    const { error } = await supabase.rpc('add_member_by_email', {
      gid: group.id,
      member_email: email,
    })
    if (error) {
      setMessage(error.message)
    } else {
      setEmail('')
      setMessage('Member added!')
      setRefresh((r) => r + 1)
    }
  }

  function handleEdit(expense) {
    setEditing(expense)
    document.getElementById('expense-form')?.scrollIntoView({ behavior: 'smooth' })
  }

  const isCreator = group.created_by === userId

  return (
    <div>
      <button className="secondary" onClick={onBack}>
        ← Back to groups
      </button>
      <h2>{group.name}</h2>

      <div className="card">
        <h3>Members</h3>
        <ul>
          {members.map((m) => (
            <li key={m.id}>
              {m.email}
              {m.id === group.created_by ? ' (creator)' : ''}
            </li>
          ))}
        </ul>

        {isCreator && (
          <div>
            <input
              type="email"
              placeholder="Friend's email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button onClick={handleAddMember}>Add member</button>
          </div>
        )}
        <p>{message}</p>
      </div>

      <Balances
        groupId={group.id}
        members={members}
        userId={userId}
        refresh={expenseRefresh}
      />

      <AddExpense
        key={editing ? editing.id : 'new'}
        groupId={group.id}
        members={members}
        userId={userId}
        editing={editing}
        onCancel={() => setEditing(null)}
        onAdded={() => setExpenseRefresh((r) => r + 1)}
      />

      <ExpenseList
        groupId={group.id}
        members={members}
        refresh={expenseRefresh}
        onChanged={() => setExpenseRefresh((r) => r + 1)}
        onEdit={handleEdit}
      />
    </div>
  )
}

export default GroupDetail