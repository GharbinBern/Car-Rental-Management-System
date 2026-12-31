import Calendar, { CalendarKey } from '../components/Calendar'
import CarDrawing from '../components/CarDrawing'
import { LoadError, PageShape } from '../components/Feedback'
import { apiService } from '../services/api'
import { useData, useTitle, useWide } from '../utils/hooks'
import { capital, formatDate, fullDate, inWords, isoDay, isPast, mondayOf, today } from '../utils/format'
import { carName } from '../utils/cars'

const are = (count) => (count === 1 ? 'is' : 'are')

export default function Today() {
  useTitle('Today')
  const wide = useWide()
  const start = mondayOf(today())
  const { data, error, reload } = useData(
    () => Promise.all([apiService.getVehicles(), apiService.getCalendar(isoDay(start), 21)]),
    [isoDay(start)],
  )
  if (error && !data) return <LoadError error={error} retry={reload} />
  if (!data) return <PageShape />

  const [cars, calendar] = data
  const out = cars.filter((car) => car.status === 'Rented')
    .sort((a, b) => (a.due_back || '9999').localeCompare(b.due_back || '9999'))
  const free = cars.filter((car) => car.status === 'Available').length
  const shop = cars.length - out.length - free
  const statuses = Object.fromEntries(cars.map((car) => [car.vehicle_id, car.status]))
  const shown = wide ? out : out.slice(0, 4)

  return (
    <>
      <section className="on-navy bg-navy text-white">
        <div className="wrap pb-7 pt-6 lg:pb-10 lg:pt-[38px]">
          <div className="flex flex-wrap items-baseline justify-between gap-x-10 gap-y-2">
            <h1>{capital(inWords(out.length))} {out.length === 1 ? 'car is' : 'cars are'} out on the road</h1>
            <span className="hidden text-[19px] lg:block">{fullDate(today())}</span>
          </div>
          <p className="mt-2 hidden text-[19px] lg:block">
            {out.length > 0 && 'In order of return. '}
            {out.length > 0 ? 'Another ' : ''}{inWords(free)} {are(free)} in the garage and {inWords(shop)} {are(shop)} in the workshop.
          </p>
          <p className="mt-1.5 lg:hidden">{fullDate(today())}.{out.length > 0 && ' These come back next.'}</p>
          {out.length > 0 && (
            <ul className="mt-5 grid grid-cols-2 gap-x-[18px] gap-y-[22px] lg:mt-[34px] lg:grid-cols-[repeat(auto-fit,minmax(108px,1fr))] lg:gap-y-7">
              {shown.map((car) => (
                <li key={car.vehicle_id} className="min-w-0 max-w-[260px]">
                  <div className="border-b-2 border-white px-0.5">
                    <CarDrawing style={car.body_style} status="Rented" line="#fff" />
                  </div>
                  <div className="pt-2.5 leading-[1.25]">
                    {car.due_back && <strong className="block text-[21px]">{formatDate(car.due_back)}</strong>}
                    <span className="text-[16px]">
                      {car.due_back && isPast(car.due_back) && <strong>Overdue. </strong>}{carName(car)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <section className="wrap pb-11 pt-6 lg:pt-10">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-7 gap-y-3">
          <h2>{wide ? 'The next three weeks' : 'The next 12 days'}</h2>
          <CalendarKey />
        </div>
        <Calendar items={calendar.items} start={start} days={wide ? 21 : 12} compact={!wide} statuses={statuses} />
      </section>
    </>
  )
}
