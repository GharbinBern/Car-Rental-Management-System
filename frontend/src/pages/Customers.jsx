import { useState } from 'react'
import Dialog from '../components/Dialog'
import { LoadError, Notice, PageShape } from '../components/Feedback'
import { apiService, explain } from '../services/api'
import { useData, useTitle } from '../utils/hooks'
import { formatDate, isoDay, plural, today } from '../utils/format'

/** Count each customer's rentals and find the latest one that has started. */
function addHistory(customers, rentals) {
  const now = isoDay(today())
  return customers.map((customer) => {
    const own = rentals.filter((r) => r.customer_id === customer.customer_id && r.status !== 'Cancelled')
    const started = own.map((r) => r.pickup_date).filter((day) => day <= now).sort()
    return { ...customer, name: `${customer.first_name} ${customer.last_name}`, rentals: own.length, last: started.at(-1) }
  }).sort((a, b) => a.name.localeCompare(b.name))
}

export default function Customers() {
  useTitle('Customers')
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(null)   // {} for a new customer, or the customer being changed
  const [notice, setNotice] = useState('')
  const { data, error, reload } = useData(() => Promise.all([apiService.getCustomers(), apiService.getRentals()]))
  if (error && !data) return <LoadError error={error} retry={reload} />
  if (!data) return <PageShape />

  const customers = addHistory(...data)
  const words = search.trim().toLowerCase()
  const found = customers.filter((c) => `${c.name} ${c.email || ''} ${c.phone || ''} ${c.country_of_residence || ''}`.toLowerCase().includes(words))

  return (
    <>
      <section className="bg-pale">
        <div className="wrap flex flex-wrap items-center justify-between gap-5 pb-7 pt-6 lg:pt-[34px]">
          <h1 className="text-navy">{plural(customers.length, 'customer')}</h1>
          <button type="button" className="btn btn-main" onClick={() => { setNotice(''); setForm({}) }}>Add a customer</button>
        </div>
      </section>
      <div className="wrap pb-12 pt-6">
        <Notice className="mb-6">{notice}</Notice>
        <label className="field mb-7 max-w-md"><span>Search by name, country, email or phone</span>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <ul className="rows">
          {found.map((c) => (
            <li key={c.customer_id} className="flex items-center gap-4 py-2.5">
              <div className="grid min-w-0 flex-1 gap-x-5 lg:grid-cols-[2fr_1fr_1fr_1.4fr] lg:items-center">
                <strong className="text-[19px]">{c.name}</strong>
                <span>{c.country_of_residence}</span>
                <span>{c.rentals ? plural(c.rentals, 'rental') : 'No rentals yet'}</span>
                <span className="text-grey">{c.last && `Last rental ${formatDate(c.last)}`}</span>
              </div>
              <button type="button" className="btn flex-none" aria-label={`Change ${c.name}`}
                onClick={() => { setNotice(''); setForm(c) }}>Change</button>
            </li>
          ))}
        </ul>
        {found.length === 0 && <p className="mt-5">No customer matches this search.</p>}
      </div>
      {form && (
        <CustomerForm customer={form} onClose={() => setForm(null)}
          onSaved={(saved) => { setForm(null); setNotice(`${saved.first_name} ${saved.last_name} is saved.`); reload() }} />
      )}
    </>
  )
}

function CustomerForm({ customer, onClose, onSaved }) {
  const isNew = !customer.customer_id
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async (event) => {
    event.preventDefault()
    const form = new FormData(event.target)
    const values = Object.fromEntries([...form].filter(([, value]) => value !== ''))
    values.is_loyalty_member = form.has('is_loyalty_member')
    setSaving(true)
    setProblem('')
    try {
      onSaved(await (isNew ? apiService.addCustomer(values) : apiService.updateCustomer(customer.customer_id, values)))
    } catch (error) {
      setProblem(explain(error))
      setSaving(false)
    }
  }

  const field = (name, label, props) => (
    <label className="field"><span>{label}</span><input name={name} defaultValue={customer[name] ?? ''} {...props} /></label>
  )

  return (
    <Dialog title={isNew ? 'Add a customer' : `Change ${customer.name}`} onClose={onClose}>
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        {field('first_name', 'First name', { required: true, minLength: 2, maxLength: 50 })}
        {field('last_name', 'Last name', { required: true, minLength: 2, maxLength: 50 })}
        {field('email', 'Email', { type: 'email' })}
        {field('phone', 'Phone, 9 to 15 digits', { type: 'tel' })}
        {field('country_of_residence', 'Country', { maxLength: 50 })}
        {field('date_of_birth', 'Date of birth', { type: 'date', max: isoDay(today()) })}
        {field('license_number', 'Driving licence number', { maxLength: 50 })}
        <label className="flex min-h-[44px] items-center gap-3 sm:self-end">
          <input type="checkbox" name="is_loyalty_member" defaultChecked={customer.is_loyalty_member} className="h-6 w-6 accent-navy" />
          Loyalty member
        </label>
        <Notice urgent className="sm:col-span-2">{problem}</Notice>
        <button className="btn btn-main sm:col-span-2 sm:justify-self-start" disabled={saving}>{saving ? 'Saving' : 'Save the customer'}</button>
      </form>
    </Dialog>
  )
}
