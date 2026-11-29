import { cn } from 'cn'
import { PersonAvatar } from '@/components/elements/PersonAvatar'
import type { CalendarColumn } from '@/lib/owner-calendar'

type SpecialistFilterProps = {
  columns: CalendarColumn[]
  visibleIds: Set<string>
  filtered: boolean
  onToggle: (id: string) => void
  onShowAll: () => void
}

const chipClass =
  'flex h-9 items-center gap-2 rounded-full border pr-3.5 pl-1 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50'

export function SpecialistFilter({
  columns,
  visibleIds,
  filtered,
  onToggle,
  onShowAll,
}: SpecialistFilterProps) {
  return (
    <div
      role="group"
      aria-label="Specialists"
      className="flex flex-wrap items-center gap-2"
    >
      <button
        type="button"
        aria-pressed={!filtered}
        onClick={onShowAll}
        className={cn(
          chipClass,
          'pl-3.5',
          !filtered
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-border bg-background hover:bg-secondary',
        )}
      >
        All
      </button>
      {columns.map((column) => {
        const pressed = filtered && visibleIds.has(column.id)
        return (
          <button
            key={column.id}
            type="button"
            aria-pressed={pressed}
            onClick={() => onToggle(column.id)}
            className={cn(
              chipClass,
              pressed
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-background hover:bg-secondary',
            )}
          >
            <PersonAvatar name={column.name} seed={column.id} size="sm" />
            {column.name}
          </button>
        )
      })}
    </div>
  )
}
