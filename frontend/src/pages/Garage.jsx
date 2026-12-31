import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Calendar, { CalendarKey } from '../components/Calendar'
import CarDrawing from '../components/CarDrawing'
import CityFilter from '../components/CityFilter'
import Dialog from '../components/Dialog'
import { LoadError, Notice, PageShape } from '../components/Feedback'
import Money from '../components/Money'
import { useAuth } from '../contexts/AuthContext'
import { apiService, explain } from '../services/api'
import { useData, useTitle, useWide } from '../utils/hooks'
import { formatDate, isoDay, mondayOf, plural, today } from '../utils/format'
import { BODY_STYLES, carName, statusLine } from '../utils/cars'

export default function Garage() {
  useTitle('Garage')
  const { isDemo } = useAuth()
  const [params, setParams] = useSearchParams()
  const [form, setForm] = useState(null)   // {} for a new car, or the car being changed
  const { data, error, reload } = useData(() => Promise.all([apiService.getVehicles(), apiService.getBranches()]))
  if (error && !data) return <LoadError error={error} retry={reload} />
  if (!data) return <PageShape />

  const [all, branches] = data
  const set = (name, value) => setParams((old) => {
    if (value) old.set(name, value)
    else old.delete(name)
    return old
  }, { replace: true })

  const city = params.get('city') || ''
  const cars = all.filter((car) => !city || car.city === city)
  const chosen = all.find((car) => car.vehicle_code === params.get('car'))
  const groups = [...BODY_STYLES, [null, 'Other cars']]
    .map(([style, title]) => [title, cars.filter((car) => (car.body_style || null) === style)])
    .filter(([, group]) => group.length > 0)

  return (
    <>
      <section className="bg-pale">
        <div className="wrap flex flex-wrap items-center justify-between gap-5 pb-7 pt-6 lg:pt-[34px]">
          <div>
            <h1 className="text-navy">
              {plural(cars.length, 'car')}{city && ` in ${city}`}, {cars.filter((car) => car.status === 'Available').length} free today
            </h1>
            <ul className="mt-4 flex flex-wrap items-center gap-x-[34px] gap-y-2.5">
              {[['Available', 'In the garage'], ['Rented', 'On the road'], ['Maintenance', 'In the workshop']].map(([status, label]) => (
                <li key={status} className="flex items-center gap-2.5"><CarDrawing status={status} width="74px" />{label}</li>
              ))}
            </ul>
          </div>
          {!isDemo && <button type="button" className="btn" onClick={() => setForm({})}>Add a car</button>}
        </div>
      </section>
      <div className="wrap pb-12 pt-5">
        <CityFilter cities={branches.filter((b) => b.cars > 0).map((b) => b.city)} value={city} onChange={(value) => set('city', value)} />
        {groups.map(([title, group]) => (
          <section key={title} className="mt-9">
            <h2 className="mb-3.5 text-[30px]">{title}</h2>
            <ul className="grid grid-cols-2 gap-y-7 lg:grid-cols-4">
              {group.map((car) => (
                <li key={car.vehicle_id}>
                  <button type="button" className="group flex h-full w-full flex-col text-left" onClick={() => set('car', car.vehicle_code)}>
                    <span className="block w-full border-b-2 border-ink px-2 lg:px-6"><CarDrawing style={car.body_style} status={car.status} /></span>
                    <span className="block pl-2 pr-2 pt-3 lg:pl-6 lg:pr-3.5">
                      <strong className="block text-[19px] group-hover:text-navy group-hover:underline">{carName(car)}</strong>
                      {car.city && <span className="block lg:inline">{car.city}<span className="hidden lg:inline">, </span></span>}
                      <span className="whitespace-nowrap"><Money amount={car.daily_rate} /> a day</span><br />
                      <span className={`text-navy ${car.status === 'Available' ? '' : 'font-semibold'}`}>{statusLine(car)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {cars.length === 0 && <p className="mt-9">There are no cars here yet.</p>}
      </div>
      {chosen && !form && (
        <CarDetails car={chosen} onClose={() => set('car', '')} onEdit={isDemo ? null : () => setForm(chosen)} />
      )}
      {form && (
        <CarForm car={form} branches={branches} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload() }} />
      )}
    </>
  )
}

function CarDetails({ car, onClose, onEdit }) {
  const wide = useWide()
  const start = mondayOf(today())
  const { data, error } = useData(() => apiService.getCalendar(isoDay(start), 21), [])
  const facts = [
    ['Price', <><Money amount={car.daily_rate} /> a day</>],
    ['City', car.city],
    ['Plate', car.plate_number],
    ['Seats', car.seating_capacity],
    ['Last service', car.last_service && formatDate(car.last_service)],
  ].filter(([, value]) => value)

  return (
    <Dialog title={carName(car)} onClose={onClose}>
      <div className="max-w-[340px] border-b-2 border-ink px-2"><CarDrawing style={car.body_style} status={car.status} /></div>
      <p className="mt-3 text-[19px] font-semibold text-navy">{statusLine(car)}</p>
      <dl className="mt-4 border-t border-rule">
        {facts.map(([label, value]) => (
          <div key={label} className="flex gap-4 border-b border-rule py-2">
            <dt className="w-28 flex-none text-grey">{label}</dt><dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mb-3 mt-6">{wide ? 'The next three weeks' : 'The next 12 days'}</h3>
      {error && <Notice urgent>{explain(error)}</Notice>}
      {data && (
        <>
          <CalendarKey />
          <div className="mt-3">
            <Calendar names={false} start={start} days={wide ? 21 : 12} items={data.items.filter((item) => item.vehicle_id === car.vehicle_id)} />
          </div>
        </>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to={`/rentals/new?car=${encodeURIComponent(car.vehicle_code)}`} className="btn btn-main">Book this car</Link>
        {onEdit && <button type="button" className="btn" onClick={onEdit}>Change details</button>}
      </div>
    </Dialog>
  )
}

function CarForm({ car, branches, onClose, onSaved }) {
  const isNew = !car.vehicle_id
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async (event) => {
    event.preventDefault()
    const values = Object.fromEntries([...new FormData(event.target)].filter(([, value]) => value !== ''))
    setSaving(true)
    setProblem('')
    try {
      if (isNew) await apiService.addVehicle(values)
      else await apiService.updateVehicle(car.vehicle_code, values)
      onSaved()
    } catch (error) {
      setProblem(explain(error))
      setSaving(false)
    }
  }

  return (
    <Dialog title={isNew ? 'Add a car' : `Change ${carName(car)}`} onClose={onClose}>
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <label className="field"><span>Make</span><input name="brand" required defaultValue={car.brand} /></label>
        <label className="field"><span>Model</span><input name="model" required defaultValue={car.model} /></label>
        {isNew && (
          <>
            <label className="field"><span>Code, such as ACC-TY002</span><input name="vehicle_code" required minLength={2} maxLength={10} /></label>
            <label className="field"><span>City</span>
              <select name="branch_id" required>{branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.city}</option>)}</select>
            </label>
          </>
        )}
        <label className="field"><span>Shape</span>
          <select name="body_style" defaultValue={car.body_style || 'saloon'}>
            {BODY_STYLES.map(([style, , one]) => <option key={style} value={style}>{one}</option>)}
          </select>
        </label>
        <label className="field"><span>Price a day, in euros</span><input name="daily_rate" type="number" min="1" step="0.01" required defaultValue={car.daily_rate} /></label>
        <label className="field"><span>Seats</span><input name="seating_capacity" type="number" min="1" max="20" defaultValue={car.seating_capacity} /></label>
        {!isNew && (
          <label className="field"><span>Off the road with no end date</span>
            <select name="status" defaultValue="">
              <option value="">Leave as it is</option>
              <option value="Maintenance">Take off the road</option>
              <option value="Available">Put back in use</option>
            </select>
          </label>
        )}
        <Notice urgent className="sm:col-span-2">{problem}</Notice>
        <button className="btn btn-main sm:col-span-2 sm:justify-self-start" disabled={saving}>{saving ? 'Saving' : 'Save the car'}</button>
      </form>
    </Dialog>
  )
}
