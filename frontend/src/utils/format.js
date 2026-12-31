const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December']
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']

/** Read the day from "2027-01-08" or "2027-01-08T10:00:00", without moving it to another time zone. */
export function toDay(value) {
  if (value instanceof Date) return new Date(value.getFullYear(), value.getMonth(), value.getDate())
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return new Date(year, month - 1, day)
}

export const today = () => toDay(new Date())
export const addDays = (day, count) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + count)
export const daysBetween = (from, to) => Math.round((toDay(to) - toDay(from)) / 86400000)
export const mondayOf = (day) => addDays(day, -((day.getDay() + 6) % 7))
export const isPast = (value) => toDay(value) < today()

const two = (number) => String(number).padStart(2, '0')
export const isoDay = (day) => `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`
/** The value of a date and time field, in the time the user sees on the clock. */
export const isoMinute = (time) => `${isoDay(time)}T${two(time.getHours())}:${two(time.getMinutes())}`

/** The year is left out this year, and for the next three months, where it is clear. */
function year(day) {
  const ahead = daysBetween(today(), day)
  return day.getFullYear() === today().getFullYear() || (ahead > 0 && ahead <= 92) ? '' : ` ${day.getFullYear()}`
}

/** "8 Jan" */
export function shortDate(value) {
  const day = toDay(value)
  return `${day.getDate()} ${MONTHS[day.getMonth()].slice(0, 3)}${year(day)}`
}

/** "Fri 8 Jan" */
export const formatDate = (value) => `${DAYS[toDay(value).getDay()].slice(0, 3)} ${shortDate(value)}`

/** "8 January" */
export function longDate(value) {
  const day = toDay(value)
  return `${day.getDate()} ${MONTHS[day.getMonth()]}${year(day)}`
}

/** "Friday 8 January" */
export const fullDate = (value) => `${DAYS[toDay(value).getDay()]} ${longDate(value)}`

/** "2026-12" becomes "Dec 2026" */
export const formatMonth = (value) => `${MONTHS[Number(value.slice(5, 7)) - 1].slice(0, 3)} ${value.slice(0, 4)}`

/** "€3,120", with cents only when there are some */
export function formatMoney(amount) {
  const value = Number(amount)
  const digits = Number.isInteger(value) ? 0 : 2
  return `€${value.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}

/** Numbers up to twelve are written as words */
export const inWords = (number) => NUMBERS[number] ?? String(number)
export const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1)
export const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`
