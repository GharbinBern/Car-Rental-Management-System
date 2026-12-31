import { formatMoney } from '../utils/format'

export default function Money({ amount, className = '' }) {
  return <span className={`whitespace-nowrap ${className}`}>{formatMoney(amount)}</span>
}
