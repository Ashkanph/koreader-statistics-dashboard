import { useId } from 'react'

interface Props {
  years: number[]
  /** Selected year, or null for all years. */
  value: number | null
  onChange: (year: number | null) => void
}

export function YearSelect({ years, value, onChange }: Props) {
  const id = useId()
  return (
    // A separate label: wrapping the select would add the selected option to its name.
    <div className="year-filter">
      <label htmlFor={id}>Year</label>
      <select
        id={id}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      >
        <option value="">All years</option>
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </div>
  )
}
