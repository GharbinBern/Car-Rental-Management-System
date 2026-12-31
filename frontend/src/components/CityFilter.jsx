/** City buttons in alphabetical order. On a phone they scroll sideways in one row. */
export default function CityFilter({ cities, value, onChange }) {
  return (
    <div role="group" aria-label="City"
      className="-mx-5 flex gap-2 overflow-x-auto px-5 py-1.5 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
      {['', ...[...cities].sort((a, b) => a.localeCompare(b))].map((city) => (
        <button key={city} type="button" aria-pressed={city === value} onClick={() => onChange(city)}
          className={`btn flex-none px-[18px] ${city === value ? 'btn-main font-normal' : ''}`}>
          {city || 'All cities'}
        </button>
      ))}
    </div>
  )
}
