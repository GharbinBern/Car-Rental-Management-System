import { daysBetween, isPast, shortDate, today } from './format'

export const BODY_STYLES = [
  ['suv', 'SUVs', 'SUV'],
  ['saloon', 'Saloons', 'Saloon'],
  ['coupe', 'Coupés', 'Coupé'],
  ['convertible', 'Convertibles', 'Convertible'],
  ['super', 'Supercars', 'Supercar'],
]

export const carName = (car) => `${car.brand} ${car.model}`

/** One line that says where a car is today */
export function statusLine(car) {
  if (car.status === 'Maintenance') return car.workshop_until ? `In the workshop until ${shortDate(car.workshop_until)}` : 'In the workshop'
  if (car.status === 'Rented') {
    if (!car.due_back) return 'On the road'
    return isPast(car.due_back) ? `Overdue since ${shortDate(car.due_back)}` : `Back ${shortDate(car.due_back)}`
  }
  if (!car.next_booking) return 'Free'
  return daysBetween(today(), car.next_booking) <= 0 ? 'Booked, waiting for pick-up' : `Free until ${shortDate(car.next_booking)}`
}
