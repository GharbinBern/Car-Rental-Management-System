import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import CarDrawing from '../components/CarDrawing'
import { LoadError, Notice, PageShape, RowsShape } from '../components/Feedback'
import Money from '../components/Money'
import { apiService, explain } from '../services/api'
import { useData, useTitle } from '../utils/hooks'
import { addDays, formatDate, isoDay, isoMinute, isPast, longDate, plural, today } from '../utils/format'

export default function NewRental() {
  useTitle('New rental')
  const { data, error, reload } = useData(
    () => Promise.all([apiService.getCustomers(), apiService.getBranches(), apiService.getVehicles()]),
  )
  if (error && !data) return <LoadError error={error} retry={reload} />
  if (!data) return <PageShape />
  const [customers, branches, vehicles] = data
  const cities = branches.filter((b) => b.cars > 0).sort((a, b) => a.city.localeCompare(b.city))
  return <Booking customers={customers} branches={cities} vehicles={vehicles} />
}

const at = (day, hour) => isoMinute(new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour))

function Booking({ customers, branches, vehicles }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const asked = vehicles.find((car) => car.vehicle_code === params.get('car'))
  const [customer, setCustomer] = useState('')
  const [city, setCity] = useState(asked?.city || branches[0]?.city || '')
  const [pickup, setPickup] = useState(() => at(addDays(today(), 1), 10))
  const [return_, setReturn] = useState(() => at(addDays(today(), 5), 10))
  const [chosen, setChosen] = useState(asked?.vehicle_id ?? null)
  const [answer, setAnswer] = useState(null)        // the latest list of cars
  const [checking, setChecking] = useState(true)
  const [dateProblem, setDateProblem] = useState('')
  const [refused, setRefused] = useState(null)      // { id, text } next to the car that was refused
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState(false)
  const [round, setRound] = useState(0)
  const customerField = useRef(null)

  useEffect(() => {
    let current = true
    if (!pickup || !return_) {
      setDateProblem('Choose a pick-up and a return.')
      return
    }
    setChecking(true)
    // A short wait, so that typing a date does not send a request for every key
    const timer = setTimeout(() => {
      apiService.getAvailability(pickup, return_).then(
        (data) => {
          if (!current) return
          setAnswer(data)
          setDateProblem('')
          setChecking(false)
        },
        (error) => {
          if (!current) return
          setAnswer(null)
          setDateProblem(explain(error))
          setChecking(false)
        },
      )
    }, 250)
    return () => { current = false; clearTimeout(timer) }
  }, [pickup, return_, city, round])

  const changePickup = (value) => {
    setPickup(value)
    if (value && return_ && return_ <= value) {
      const next = new Date(value)
      next.setDate(next.getDate() + 1)
      setReturn(isoMinute(next))
    }
  }

  const cars = answer?.cars || []
  const here = cars.filter((car) => car.city === city)
  const freeHere = here.filter((car) => car.free).length
  const country = branches.find((branch) => branch.city === city)?.country
  const nearby = cars.filter((car) => car.free && car.city !== city && car.country === country)
  const pick = [...here, ...nearby].find((car) => car.vehicle_id === chosen && car.free)
  const byId = Object.fromEntries(vehicles.map((car) => [car.vehicle_id, car]))

  const choose = (id) => {
    setChosen(id)
    setProblem('')
    setRefused(null)
  }

  const confirm = async () => {
    if (!customer) {
      setProblem('Choose a customer first.')
      customerField.current.focus()
      return
    }
    setSaving(true)
    setProblem('')
    setRefused(null)
    try {
      const rental = await apiService.addRental({
        customer_id: Number(customer), vehicle_id: pick.vehicle_id, pickup_datetime: pickup, return_datetime: return_,
      })
      navigate('/rentals', {
        state: { notice: `${rental.vehicle_info} is booked for ${rental.customer_name}, from ${formatDate(rental.pickup_date)} to ${formatDate(rental.expected_return_date)}.` },
      })
    } catch (error) {
      if (error.response?.status === 409) {
        setRefused({ id: pick.vehicle_id, text: explain(error) })
        setChosen(null)
        setRound((n) => n + 1)
      } else {
        setProblem(explain(error))
      }
      setSaving(false)
    }
  }

  const row = (car) => (
    <CarRow key={car.vehicle_id} car={car} now={byId[car.vehicle_id]} chosen={car === pick} elsewhere={car.city !== city}
      refused={refused?.id === car.vehicle_id ? refused.text : ''} onChoose={() => choose(car.vehicle_id)} />
  )

  return (
    <div className="wrap grid gap-x-11 gap-y-8 pb-11 pt-5 lg:grid-cols-[360px_1fr] lg:grid-rows-[auto_1fr] lg:gap-y-7">
      <section className="min-w-0">
        <h1 className="text-navy lg:text-[44px]">New rental</h1>
        <div className="mt-4 grid gap-4">
          <label className="field"><span>Customer</span>
            <select ref={customerField} value={customer} onChange={(event) => { setCustomer(event.target.value); setProblem('') }}>
              <option value="">Choose a customer</option>
              {[...customers].sort((a, b) => a.first_name.localeCompare(b.first_name)).map((c) => (
                <option key={c.customer_id} value={c.customer_id}>{c.first_name} {c.last_name}</option>
              ))}
            </select>
          </label>
          <label className="field"><span>City</span>
            <select value={city} onChange={(event) => setCity(event.target.value)}>
              {branches.map((branch) => <option key={branch.branch_id}>{branch.city}</option>)}
            </select>
          </label>
          <label className="field"><span>Pick-up</span>
            <input type="datetime-local" min={`${isoDay(today())}T00:00`} value={pickup} onChange={(event) => changePickup(event.target.value)} />
          </label>
          <label className="field"><span>Return</span>
            <input type="datetime-local" min={pickup} value={return_} onChange={(event) => setReturn(event.target.value)} />
          </label>
        </div>
      </section>

      <section className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1" aria-busy={checking}>
        <div aria-live="polite">
          <h2 className="text-[30px] lg:mt-2">
            {dateProblem ? 'Check the dates' : answer
              ? `${freeHere} of ${plural(here.length, 'car')} in ${city} ${freeHere === 1 ? 'is' : 'are'} free on these dates`
              : 'Looking for free cars'}
          </h2>
        </div>
        <p className="mb-3 mt-1">
          {dateProblem || 'Dates are checked again when you confirm, so a car cannot be booked twice.'}
        </p>
        {!answer && !dateProblem && <RowsShape />}
        {answer && !dateProblem && (
          <>
            <ul className="rows">{here.map(row)}</ul>
            {nearby.length > 0 && (
              <>
                <h3 className="mb-2.5 mt-[30px]">Also free nearby</h3>
                <ul className="rows">{nearby.map(row)}</ul>
              </>
            )}
          </>
        )}
      </section>

      <section aria-label="Price" className="on-navy self-start rounded-md bg-navy px-[22px] py-5 text-[18px] leading-normal text-white lg:col-start-1">
        {pick && !dateProblem ? (
          <>
            <p>{pick.vehicle_info}</p>
            <p className="flex justify-between gap-4">
              <span>{plural(answer.days, 'day')} at <Money amount={pick.daily_rate} /></span><Money amount={pick.total} />
            </p>
            <p className="mt-2.5 flex justify-between gap-4 border-t border-white pt-2 text-[26px] font-semibold">
              <span>Total</span><Money amount={pick.total} />
            </p>
          </>
        ) : <p>Choose a free car to see the price.</p>}
        <button type="button" className="btn mt-3.5 w-full text-[18px]" disabled={!pick || !!dateProblem || checking || saving} onClick={confirm}>
          {saving ? 'Checking the dates' : 'Confirm booking'}
        </button>
        <Notice urgent className="mt-3.5">{problem}</Notice>
      </section>
    </div>
  )
}

/** Why a car cannot be booked for these dates */
function whyNot(car, now) {
  if (car.reason === 'workshop') {
    return car.busy_from ? `Not free. In the workshop from ${longDate(car.busy_from)}` : 'Not free. In the workshop, with no end date yet'
  }
  const out = now?.status === 'Rented' && now.due_back && isPast(car.busy_from)
  if (out) return isPast(now.due_back) ? 'Not free. On the road and overdue' : `Not free. On the road until ${longDate(now.due_back)}`
  return `Not free. Booked from ${longDate(car.busy_from)}`
}

function CarRow({ car, now, chosen, elsewhere, refused, onChoose }) {
  const outNow = car.free && now?.status === 'Rented' && now.due_back
  // On this page the drawing is about the chosen dates, so a car that is not free is filled but faded
  return (
    <li className={`flex flex-wrap items-center gap-x-5 gap-y-2 px-3.5 py-3 ${chosen ? 'bg-pale' : ''}`}>
      <CarDrawing style={car.body_style} status={car.free ? 'Available' : 'Taken'} width="112px" />
      <span className="min-w-0 flex-[1_1_150px] leading-[1.3]">
        <strong className="block text-[19px]">{car.vehicle_info}</strong>
        <span className={car.free ? '' : 'text-navy'}>
          {elsewhere && `${car.city}. `}
          {car.free ? `Free${outNow ? `. Out until ${longDate(now.due_back)}` : ''}` : whyNot(car, now)}
        </span>
      </span>
      {car.free && (
        <span className="ml-auto flex items-center gap-5">
          <Money amount={car.total} className="text-[20px] font-semibold" />
          <button type="button" className={`btn w-[104px] ${chosen ? 'btn-main' : ''}`} aria-pressed={chosen}
            aria-label={`${chosen ? 'Chosen' : 'Choose'} ${car.vehicle_info}`} onClick={onChoose}>
            {chosen ? 'Chosen' : 'Choose'}
          </button>
        </span>
      )}
      {refused && <Notice urgent className="w-full">{refused}. Choose another car or other dates.</Notice>}
    </li>
  )
}
