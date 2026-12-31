import CarDrawing from './CarDrawing'
import { addDays, daysBetween, formatDate, longDate, today } from '../utils/format'

const LETTERS = 'SMTWTFS'
const KINDS = {
  on_the_road: ['On the road', 'border-2 border-navy bg-navy text-white'],
  booked: ['Booked', 'border-2 border-navy bg-white text-navy'],
  workshop: ['Workshop', 'border-2 border-dashed border-grey bg-pale text-ink'],
}

export function CalendarKey() {
  return (
    <ul className="flex flex-wrap gap-x-[22px] gap-y-1.5 text-[16px]">
      {Object.entries(KINDS).map(([kind, [label, look]]) => (
        <li key={kind} className="flex items-center gap-2">
          <i aria-hidden="true" className={`h-3.5 w-7 rounded-full ${look}`} />{label}
        </li>
      ))}
    </ul>
  )
}

/** Work out where each bar of one car starts and ends, counted in columns. */
function placeBars(items, start, days, columnWidth) {
  const now = daysBetween(start, today())
  const bars = items.map((item) => {
    const from = daysBetween(start, item.starts)
    const due = daysBetween(start, item.ends)
    const overdue = item.kind === 'on_the_road' && due < now
    // The return day counts in full. An overdue car is still out, so its bar runs to today.
    return { item, overdue, from, to: (overdue ? now : due) + 1 }
  })
  bars.forEach((bar, i) => {
    const next = bars[i + 1]
    // One customer returns the car on the day the next one takes it: they share that day
    if (next && next.from < bar.to) bar.to = next.from = next.from + 0.5
  })
  const seen = bars.filter((bar) => bar.to > 0 && bar.from < days)
  return seen.map((bar, i) => {
    const left = Math.max(0, bar.from)
    const right = Math.min(days, bar.to)
    const label = bar.overdue ? `${bar.item.label}, overdue` : bar.item.label
    const needed = (label.length * 8.6 + 30) / columnWidth
    const roomBefore = left - (i > 0 ? Math.min(days, seen[i - 1].to) : 0)
    const roomAfter = (i + 1 < seen.length ? seen[i + 1].from : days) - right
    // A name that does not fit in its bar is written beside it
    const beside = right - left >= needed ? null : roomAfter >= needed ? 'after' : roomBefore >= needed ? 'before' : null
    return { ...bar, left, right, label, beside }
  })
}

function Track({ items, start, days, compact }) {
  const at = (column) => `${(column / days) * 100}%`
  const now = daysBetween(start, today())
  const firstMonday = (8 - start.getDay()) % 7
  const mondays = Array.from({ length: Math.ceil((days - firstMonday) / 7) }, (_, i) => firstMonday + i * 7)
  return (
    <ul className={`relative min-w-0 flex-1 ${compact ? 'h-[38px]' : 'h-[58px]'}`}>
      {mondays.map((column) => (
        <li key={column} aria-hidden="true" className="absolute inset-y-0 w-px bg-rule" style={{ left: at(column) }} />
      ))}
      {now >= 0 && now < days && (
        <li aria-hidden="true" className="absolute inset-y-0 bg-pale" style={{ left: at(now), width: at(1) }} />
      )}
      {placeBars(items, start, days, compact ? 28 : 36).map(({ item, from, to, left, right, label, beside }) => {
        const radius = `${from < 0 ? '0' : '16px'} ${to > days ? '0 0' : '16px 16px'} ${from < 0 ? '0' : '16px'}`
        const place = beside === 'after' ? { left: at(right) } : { right: at(days - left) }
        return (
          <li key={`${item.kind}-${item.starts}`} className="text-[16px] font-medium leading-[28px]">
            <span className="sr-only">
              {label}, {KINDS[item.kind][0].toLowerCase()} from {formatDate(item.starts)} to {formatDate(item.ends)}
            </span>
            <span aria-hidden="true" title={label}
              className={`absolute top-1/2 -mt-4 h-8 truncate ${KINDS[item.kind][1]} ${beside ? '' : 'px-3'}`}
              style={{ left: at(left), width: at(right - left), borderRadius: radius }}>
              {!beside && label}
            </span>
            {beside && (
              <span aria-hidden="true" className="absolute top-1/2 -mt-3.5 whitespace-nowrap px-2 text-ink" style={place}>{label}</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Bars that show when each car is busy. The cars keep the order in which the server sent them.
 * compact: the bar goes below the car's name. names: false when the page shows one car only.
 */
export default function Calendar({ items, start, days, statuses = {}, compact = false, names = true }) {
  const cars = [...new Map(items.map((item) => [item.vehicle_id, item])).values()]
  const now = daysBetween(start, today())
  const visible = cars
    .map((car) => ({ car, items: items.filter((item) => item.vehicle_id === car.vehicle_id) }))
    .filter((row) => placeBars(row.items, start, days, 36).length > 0)

  return (
    <div>
      <div aria-hidden="true" className="flex border-b-2 border-navy">
        {names && !compact && (
          <div className="w-[372px] flex-none self-end pb-1.5 text-[16px]">
            {longDate(start)} to {longDate(addDays(start, days - 1))}
          </div>
        )}
        {Array.from({ length: days }, (_, i) => {
          const day = addDays(start, i)
          const weekend = day.getDay() % 6 === 0
          return (
            <div key={i} className={`min-w-0 flex-1 py-[5px] text-center text-[15px] leading-5 ${
              i === now ? 'bg-navy font-semibold text-white' : weekend ? 'text-grey' : ''}`}>
              {LETTERS[day.getDay()]}<br />{day.getDate()}
            </div>
          )
        })}
      </div>
      {names ? (
        <ul>
          {visible.map(({ car, items: own }) => (
            <li key={car.vehicle_id} className={`border-b border-rule ${compact ? 'py-3' : 'flex items-center'}`}>
              <div className={`flex items-center ${compact ? 'mb-1.5 gap-3' : 'w-[372px] flex-none gap-4'}`}>
                <CarDrawing style={car.body_style} status={statuses[car.vehicle_id]} width={compact ? '84px' : '96px'} />
                <span className="text-[18px] font-medium leading-[1.2]">
                  {car.vehicle_info}<br />
                  <span className="text-[16px] font-normal text-grey">{car.city}</span>
                </span>
              </div>
              <Track items={own} start={start} days={days} compact={compact} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex border-b border-rule"><Track items={items} start={start} days={days} compact /></div>
      )}
    </div>
  )
}
