import { useState } from 'react'
import CarDrawing from '../components/CarDrawing'
import Dialog from '../components/Dialog'
import { LoadError, Notice, PageShape } from '../components/Feedback'
import Money from '../components/Money'
import { apiService, explain } from '../services/api'
import { useData, useTitle } from '../utils/hooks'
import { capital, formatDate, inWords, isoDay, today } from '../utils/format'
import { carName } from '../utils/cars'

const FIRST = 12

export default function Workshop() {
  useTitle('Workshop')
  const [form, setForm] = useState(false)
  const [notice, setNotice] = useState('')
  const [all, setAll] = useState(false)
  const { data, error, reload } = useData(() => Promise.all([apiService.getVehicles(), apiService.getMaintenance()]))
  if (error && !data) return <LoadError error={error} retry={reload} />
  if (!data) return <PageShape />

  const [cars, visits] = data
  const now = isoDay(today())
  const byId = Object.fromEntries(cars.map((car) => [car.vehicle_id, car]))
  const inside = cars.filter((car) => car.status === 'Maintenance')
  const currentVisit = (car) => visits.find((v) =>
    v.vehicle_id === car.vehicle_id && v.finish_date && v.maintenance_date <= now && v.finish_date >= now)
  const byService = [...cars].sort((a, b) => (a.last_service || '9999').localeCompare(b.last_service || '9999'))
  const planned = visits.filter((v) => v.maintenance_date > now).reverse()
  const history = visits.filter((v) => v.maintenance_date <= now)

  const visitRow = (visit) => (
    <li key={visit.maintenance_id} className="grid gap-x-5 py-3 lg:grid-cols-[230px_1fr_auto]">
      <span>{formatDate(visit.maintenance_date)}{visit.finish_date && ` to ${formatDate(visit.finish_date)}`}</span>
      <span className="min-w-0">
        <strong className="block text-[19px]">{byId[visit.vehicle_id] ? carName(byId[visit.vehicle_id]) : visit.vehicle_info}</strong>
        {visit.description}{visit.performed_by && <span className="text-grey">. {visit.performed_by}</span>}
      </span>
      {visit.cost !== null && <Money amount={visit.cost} className="text-[19px] font-semibold" />}
    </li>
  )

  return (
    <>
      <section className="bg-pale">
        <div className="wrap flex flex-wrap items-center justify-between gap-5 pb-7 pt-6 lg:pt-[34px]">
          <h1 className="text-navy">{capital(inWords(inside.length))} {inside.length === 1 ? 'car is' : 'cars are'} in the workshop</h1>
          <button type="button" className="btn btn-main" onClick={() => { setNotice(''); setForm(true) }}>Plan a workshop visit</button>
        </div>
      </section>
      <div className="wrap pb-12 pt-6">
        <Notice className="mb-6">{notice}</Notice>
        {inside.length > 0 && (
          <section>
            <h2 className="mb-3">In the workshop now</h2>
            <ul className="rows">
              {inside.map((car) => {
                const visit = currentVisit(car)
                return (
                  <li key={car.vehicle_id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3">
                    <CarDrawing style={car.body_style} status="Maintenance" width="112px" />
                    <span className="min-w-0 flex-[1_1_200px]">
                      <strong className="block text-[19px]">{carName(car)}</strong>
                      {car.city}{visit && `. ${visit.description}`}
                    </span>
                    <strong>{visit ? `Until ${formatDate(visit.finish_date)}` : 'No finish date yet'}</strong>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        {planned.length > 0 && (
          <section className="mt-10"><h2 className="mb-3">Planned visits</h2><ul className="rows">{planned.map(visitRow)}</ul></section>
        )}
        <section className="mt-10">
          <h2 className="mb-1">Last service of each car</h2>
          <p className="mb-3">The longest ago comes first. Cars with no record are at the end.</p>
          <ul className="rows">
            {(all ? byService : byService.slice(0, FIRST)).map((car) => (
              <li key={car.vehicle_id} className="flex items-center gap-4 py-2.5">
                <CarDrawing style={car.body_style} status={car.status} width="84px" />
                <span className="grid min-w-0 flex-1 gap-x-5 lg:grid-cols-[2fr_1fr_1fr] lg:items-center">
                  <strong>{carName(car)}</strong>
                  <span className="text-grey">{car.city}</span>
                  <span>{car.last_service ? formatDate(car.last_service) : 'No record'}</span>
                </span>
              </li>
            ))}
          </ul>
          {!all && cars.length > FIRST && (
            <button type="button" className="btn mt-4" onClick={() => setAll(true)}>Show all {cars.length}</button>
          )}
        </section>
        <section className="mt-10">
          <h2 className="mb-3">History</h2>
          {history.length ? <ul className="rows">{history.map(visitRow)}</ul> : <p>There are no visits yet.</p>}
        </section>
      </div>
      {form && (
        <VisitForm cars={cars} onClose={() => setForm(false)}
          onSaved={() => { setForm(false); setNotice('The visit is saved. The car cannot be booked on these dates.'); reload() }} />
      )}
    </>
  )
}

function VisitForm({ cars, onClose, onSaved }) {
  const [start, setStart] = useState(isoDay(today()))
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    setProblem('')
    try {
      await apiService.addMaintenance(Object.fromEntries([...new FormData(event.target)].filter(([, value]) => value !== '')))
      onSaved()
    } catch (error) {
      setProblem(explain(error))
      setSaving(false)
    }
  }

  return (
    <Dialog title="Plan a workshop visit" onClose={onClose}>
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <label className="field sm:col-span-2"><span>Car</span>
          <select name="vehicle_id" required defaultValue="">
            <option value="" disabled>Choose a car</option>
            {[...cars].sort((a, b) => carName(a).localeCompare(carName(b))).map((car) => (
              <option key={car.vehicle_id} value={car.vehicle_id}>{carName(car)}, {car.city}</option>
            ))}
          </select>
        </label>
        <label className="field sm:col-span-2"><span>Work to do</span><input name="description" required minLength={5} /></label>
        <label className="field"><span>Start date</span>
          <input type="date" name="maintenance_date" required value={start} onChange={(event) => setStart(event.target.value)} />
        </label>
        <label className="field"><span>Finish date</span><input type="date" name="finish_date" required min={start} /></label>
        <label className="field"><span>Cost in euros, if known</span><input type="number" name="cost" min="0" step="0.01" /></label>
        <label className="field"><span>Done by</span><input name="performed_by" maxLength={100} /></label>
        <Notice urgent className="sm:col-span-2">{problem}</Notice>
        <button className="btn btn-main sm:col-span-2 sm:justify-self-start" disabled={saving}>{saving ? 'Saving' : 'Save the visit'}</button>
      </form>
    </Dialog>
  )
}
