import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import CarDrawing from '../components/CarDrawing'
import Dialog from '../components/Dialog'
import { LoadError, Notice, PageShape } from '../components/Feedback'
import Money from '../components/Money'
import { apiService, explain } from '../services/api'
import { useData, useTitle } from '../utils/hooks'
import { formatDate, formatMoney, isoDay, isoMinute, isPast, today } from '../utils/format'

const FIRST = 10
const isOut = (rental) => rental.status === 'Active' || rental.status === 'Overdue'
const canStart = (rental) => rental.pickup_date <= isoDay(today())

function dates(rental) {
  if (isOut(rental)) {
    return isPast(rental.expected_return_date)
      ? `Overdue. It was due back ${formatDate(rental.expected_return_date)}`
      : `Due back ${formatDate(rental.expected_return_date)}`
  }
  return `${formatDate(rental.pickup_date)} to ${formatDate(rental.actual_return_date || rental.expected_return_date)}`
}

export default function Rentals() {
  useTitle('Rentals')
  const { state } = useLocation()
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState(state?.notice || '')
  const [action, setAction] = useState(null)   // { kind, rental }
  const { data, error, reload } = useData(
    () => Promise.all([apiService.getRentals(), apiService.getSummary(), apiService.getVehicles()]),
  )
  if (error && !data) return <LoadError error={error} retry={reload} />
  if (!data) return <PageShape />

  const [rentals, { money }, vehicles] = data
  const statuses = Object.fromEntries(vehicles.map((car) => [car.vehicle_id, car.status]))
  const words = search.trim().toLowerCase()
  const found = rentals.filter((r) => `${r.customer_name} ${r.vehicle_info} ${r.city || ''}`.toLowerCase().includes(words))
  const byReturn = (a, b) => a.expected_return_date.localeCompare(b.expected_return_date)
  const byPickup = (a, b) => a.pickup_date.localeCompare(b.pickup_date)
  const groups = [
    ['On the road', found.filter(isOut).sort(byReturn)],
    ['Booked', found.filter((r) => r.status === 'Reserved').sort(byPickup)],
    ['Finished', found.filter((r) => r.status === 'Completed')],
    ['Cancelled', found.filter((r) => r.status === 'Cancelled')],
  ].filter(([, group]) => group.length > 0)

  const done = (text) => {
    setAction(null)
    setNotice(text)
    reload()
    window.scrollTo(0, 0)
  }

  return (
    <>
      <section className="bg-pale">
        <div className="wrap pb-7 pt-6 lg:pt-[34px]">
          <h1 className="text-navy">Rentals</h1>
          <dl className="mt-4 flex flex-wrap gap-x-12 gap-y-4">
            {[['On the road', money.on_the_road], ['Booked', money.booked], ['Finished', money.completed]].map(([label, part]) => (
              <div key={label} className="flex flex-col-reverse">
                <dt>{label}, {part.rentals}</dt>
                <dd><Money amount={part.amount} className="text-[26px] font-semibold text-navy" /></dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <div className="wrap pb-12 pt-6">
        <Notice className="mb-6">{notice}</Notice>
        <label className="field max-w-md"><span>Search by customer, car or city</span>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        {groups.map(([title, group]) => (
          <Group key={title} title={title} rentals={group} all={!!words} statuses={statuses}
            onAction={(kind, rental) => { setNotice(''); setAction({ kind, rental }) }} />
        ))}
        {groups.length === 0 && <p className="mt-8">{words ? 'No rental matches this search.' : 'There are no rentals yet.'}</p>}
      </div>
      {action && <Confirm {...action} onClose={() => setAction(null)} onDone={done} />}
    </>
  )
}

function Group({ title, rentals, all, statuses, onAction }) {
  const [open, setOpen] = useState(false)
  const shown = all || open ? rentals : rentals.slice(0, FIRST)
  return (
    <section className="mt-9">
      <h2 className="mb-3">{title}</h2>
      <ul className="rows">
        {shown.map((rental) => (
          <li key={rental.rental_id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3">
            <CarDrawing style={rental.body_style} status={statuses[rental.vehicle_id]} width="84px" />
            <div className="grid min-w-0 flex-[1_1_200px] leading-[1.3] lg:grid-cols-2 lg:items-center lg:gap-5">
              <p>
                <strong className="block text-[19px]">{rental.vehicle_info}</strong>
                <span className="text-grey">{rental.city}</span>
              </p>
              <p><span className="block">{rental.customer_name}</span>{dates(rental)}</p>
            </div>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-2 lg:w-[460px]">
              {rental.total_cost !== null && <Money amount={rental.total_cost} className="text-[19px] font-semibold" />}
              {isOut(rental) && (
                <button type="button" className="btn" onClick={() => onAction('return', rental)}>Take the car back</button>
              )}
              {rental.status === 'Reserved' && (
                <button type="button" className="btn" onClick={() => onAction('cancel', rental)}>Cancel booking</button>
              )}
              {rental.status === 'Reserved' && canStart(rental) && (
                <button type="button" className="btn btn-main" onClick={() => onAction('pickup', rental)}>Hand over the keys</button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {shown.length < rentals.length && (
        <button type="button" className="btn mt-4" onClick={() => setOpen(true)}>Show all {rentals.length}</button>
      )}
    </section>
  )
}

const ACTIONS = {
  pickup: {
    title: 'Hand over the keys?',
    button: 'Hand over the keys',
    text: (r) => `${r.customer_name} takes the ${r.vehicle_info} now, and brings it back ${formatDate(r.expected_return_date)}.`,
    send: (r) => apiService.pickUp(r.rental_id),
    done: (r) => `${r.customer_name} now has the ${r.vehicle_info}.`,
  },
  cancel: {
    title: 'Cancel this booking?',
    button: 'Cancel booking',
    text: (r) => `${r.customer_name} has the ${r.vehicle_info} booked, ${dates(r)}. These dates become free for other customers.`,
    send: (r) => apiService.cancelRental(r.rental_id),
    done: (r) => `The booking of the ${r.vehicle_info} for ${r.customer_name} is cancelled.`,
  },
  return: {
    title: 'Take the car back?',
    button: 'Take the car back',
    text: (r) => `${r.customer_name} returns the ${r.vehicle_info}. ${dates(r)}. A return more than three hours late adds a day for each extra 24 hours started.`,
    send: (r, time) => apiService.returnVehicle(r.rental_id, { actual_return_datetime: time }),
    done: (r) => `The ${r.vehicle_info} is back. The final price is ${formatMoney(r.total_cost)}.`,
  },
}

function Confirm({ kind, rental, onClose, onDone }) {
  const { title, button, text, send, done } = ACTIONS[kind]
  const [time, setTime] = useState(() => isoMinute(new Date()))
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setProblem('')
    try {
      onDone(done(await send(rental, time)))
    } catch (error) {
      setProblem(explain(error))
      setSaving(false)
    }
  }

  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={submit}>
        <p className="max-w-prose">{text(rental)}</p>
        {kind === 'return' && (
          <label className="field mt-5 max-w-xs"><span>Returned at</span>
            <input type="datetime-local" required value={time} onChange={(event) => setTime(event.target.value)} />
          </label>
        )}
        <Notice urgent className="mt-5">{problem}</Notice>
        <button className="btn btn-main mt-6" disabled={saving}>{saving ? 'Saving' : button}</button>
      </form>
    </Dialog>
  )
}
