import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { LoadError, PageShape } from '../components/Feedback'
import Money from '../components/Money'
import { apiService } from '../services/api'
import { useData, useTitle } from '../utils/hooks'
import { formatMoney, formatMonth, isoDay, plural, today } from '../utils/format'

function saveCsv(name, rows) {
  const cell = (value) => (/[",\n]/.test(value) ? `"${String(value).replaceAll('"', '""')}"` : value)
  // The first character tells Excel that the file is UTF-8
  const text = '\ufeff' + rows.map((row) => row.map(cell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${name}-${isoDay(today())}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

/** Four or five round steps from zero to just above the highest month */
function roundSteps(highest) {
  const size = 10 ** Math.floor(Math.log10(highest / 4 || 1))
  const step = [1, 2, 2.5, 5, 10].map((n) => n * size).find((n) => n * 5 >= highest)
  return Array.from({ length: Math.ceil(highest / step) + 1 }, (_, i) => i * step)
}

function ChartNote({ active, payload }) {
  if (!active || !payload?.length) return null
  const { month, revenue, rentals } = payload[0].payload
  return (
    <div className="border-2 border-navy bg-white px-3 py-2 text-[16px]">
      <strong className="block">{month}</strong>{formatMoney(revenue)}, {plural(rentals, 'rental')}
    </div>
  )
}

export default function Reports() {
  useTitle('Reports')
  const { data, error, reload } = useData(
    () => Promise.all([apiService.getSummary(), apiService.getRevenue(), apiService.getFleetStatus()]),
  )
  if (error && !data) return <LoadError error={error} retry={reload} />
  if (!data) return <PageShape />

  const [{ money }, revenue, fleet] = data
  const months = revenue.data.map((row) => ({
    month: formatMonth(row.period), revenue: Number(row.revenue), rentals: row.rental_count,
  }))
  const cities = fleet.fleet_by_branch.map((row) => [row.city, row.total_vehicles, row.available, row.rented, row.in_maintenance].map((v, i) => (i ? Number(v) : v)))
  const steps = roundSteps(Math.max(1, ...months.map((m) => m.revenue)))
  const tick = { fill: 'var(--ink)', fontSize: 15 }

  return (
    <>
      <section className="bg-pale">
        <div className="wrap pb-8 pt-6 lg:pt-[34px]">
          <h1 className="text-navy">Reports</h1>
          <dl className="mt-5 grid gap-5 sm:grid-cols-3">
            {[
              [money.completed, 'finished rental'], [money.on_the_road, 'car on the road', 'cars on the road'],
              [money.booked, 'booking to come', 'bookings to come'],
            ].map(([part, one, many]) => (
              <div key={one} className="flex flex-col-reverse">
                <dt>{plural(part.rentals, one, many)}</dt>
                <dd><Money amount={part.amount} className="text-[34px] font-medium text-navy" /></dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <div className="wrap pb-12 pt-8">
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2>Revenue by month</h2>
            <button type="button" className="btn"
              onClick={() => saveCsv('revenue-by-month', [['Month', 'Revenue in euros', 'Rentals'], ...revenue.data.map((r) => [r.period, r.revenue, r.rental_count])])}>
              Download as CSV
            </button>
          </div>
          <p className="mb-5 mt-2">By pick-up date. Bookings that have not started are not included.</p>
          {months.length === 0 ? <p>There are no rentals in the last twelve months.</p> : (
            <>
              <div aria-hidden="true">
                <ResponsiveContainer width="100%" height={320}>
                  <BarChart data={months} margin={{ top: 8, right: 0, left: 0, bottom: 0 }} maxBarSize={72} accessibilityLayer={false}>
                    <CartesianGrid stroke="var(--rule)" vertical={false} />
                    <XAxis dataKey="month" tick={tick} tickFormatter={(month) => month.slice(0, 3)} tickLine={false} axisLine={{ stroke: 'var(--navy)', strokeWidth: 2 }} />
                    <YAxis ticks={steps} domain={[0, steps.at(-1)]} tick={tick} width={58} tickLine={false} axisLine={false} tickFormatter={(value) => (value >= 1000 ? `€${value / 1000}k` : `€${value}`)} />
                    <Tooltip content={<ChartNote />} cursor={{ fill: 'var(--pale)' }} isAnimationActive={false} />
                    <Bar dataKey="revenue" fill="var(--navy)" isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ul className="sr-only">
                {months.map((m) => <li key={m.month}>{formatMoney(m.revenue)} in {m.month}, from {plural(m.rentals, 'rental')}</li>)}
              </ul>
            </>
          )}
        </section>
        <section className="mt-12">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2>Cars by city</h2>
            <button type="button" className="btn"
              onClick={() => saveCsv('cars-by-city', [['City', 'Cars', 'Free', 'On the road', 'In the workshop'], ...cities])}>
              Download as CSV
            </button>
          </div>
          <table className="w-full border-t-2 border-navy text-[16px] lg:table-fixed lg:text-[17px]">
            <thead>
              <tr className="border-b border-rule">
                {['City', 'Cars', 'Free', 'On the road', 'Workshop'].map((name, i) => (
                  <th key={name} scope="col" className={`py-2.5 align-bottom font-medium ${i ? 'pl-2 text-right' : 'text-left'}`}>{name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cities.map(([city, ...counts]) => (
                <tr key={city} className="border-b border-rule">
                  <th scope="row" className="py-2.5 text-left font-semibold">{city}</th>
                  {counts.map((count, i) => <td key={i} className="py-2.5 pl-2 text-right">{count}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  )
}
