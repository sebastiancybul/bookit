import { useId } from 'react'
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { addDays } from '@/lib/booking-dates'
import { isIsoDate } from '@/lib/owner-calendar'

type DayNavigatorProps = {
  date: string
  today: string
  firstDay: string
  lastDay: string
  onChange: (date: string) => void
}

export function DayNavigator({
  date,
  today,
  firstDay,
  lastDay,
  onChange,
}: DayNavigatorProps) {
  const inputId = useId()

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        aria-label="Previous day"
        onClick={() => onChange(addDays(date, -1))}
      >
        <ChevronLeftIcon aria-hidden="true" />
      </Button>
      <Button
        variant="outline"
        disabled={date === today}
        onClick={() => onChange(today)}
      >
        Today
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label="Next day"
        onClick={() => onChange(addDays(date, 1))}
      >
        <ChevronRightIcon aria-hidden="true" />
      </Button>
      <label className="sr-only" htmlFor={inputId}>
        Go to date
      </label>
      <input
        id={inputId}
        type="date"
        value={date}
        min={firstDay}
        max={lastDay}
        required
        onChange={(event) => {
          const picked = event.target.value
          if (isIsoDate(picked) && picked >= firstDay && picked <= lastDay) {
            onChange(picked)
          }
        }}
        className="h-10 rounded-full border border-input bg-background px-4 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      />
    </div>
  )
}
