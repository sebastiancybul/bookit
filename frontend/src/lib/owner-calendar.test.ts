import { describe, expect, it } from 'vitest'
import {
  appointmentActions,
  calendarColumns,
  chooseDay,
  daySummary,
  formatLongDay,
  gridRange,
  isIsoDate,
  minutesInZone,
  nowMinutes,
  parseSpecialists,
  visibleColumns,
} from '@/lib/owner-calendar'
import type { Employee } from '@/services/employees'
import type { OwnerAppointment } from '@/services/ownerAppointments'

const WARSAW = 'Europe/Warsaw'

function appointment(overrides: Partial<OwnerAppointment>): OwnerAppointment {
  return {
    id: 'apt-1',
    status: 'CONFIRMED',
    startTime: '2026-12-02T09:00:00Z',
    endTime: '2026-12-02T09:45:00Z',
    employeeId: 'emp-anna',
    employeeName: 'Anna',
    offeringName: "Men's haircut",
    priceAmount: 8000,
    currency: 'PLN',
    client: {
      firstName: 'Ola',
      lastName: 'Lis',
      phone: '+48600300400',
    },
    clientNote: null,
    cancelledBy: null,
    ...overrides,
  }
}

function employee(id: string, displayName: string): Employee {
  return {
    id,
    displayName,
    position: null,
    offeringIds: [],
    accountEmail: null,
  }
}

describe('minutesInZone', () => {
  it('counts minutes from local midnight of the shown day', () => {
    expect(minutesInZone('2026-12-02T09:00:00Z', '2026-12-02', WARSAW)).toBe(
      600,
    )
  })

  it('goes past 24 hours for a visit ending after midnight', () => {
    expect(minutesInZone('2026-12-02T23:30:00Z', '2026-12-02', WARSAW)).toBe(
      24 * 60 + 30,
    )
  })

  it('uses the summer offset after the clock change', () => {
    expect(minutesInZone('2027-03-29T08:00:00Z', '2027-03-29', WARSAW)).toBe(
      600,
    )
  })
})

describe('gridRange', () => {
  it('keeps the default hours when every visit fits', () => {
    expect(gridRange([appointment({})], '2026-12-02', WARSAW)).toEqual({
      startHour: 9,
      endHour: 18,
    })
  })

  it('stretches to full hours around early and late visits', () => {
    const early = appointment({
      startTime: '2026-12-02T06:30:00Z',
      endTime: '2026-12-02T07:00:00Z',
    })
    const late = appointment({
      startTime: '2026-12-02T18:00:00Z',
      endTime: '2026-12-02T18:15:00Z',
    })
    expect(gridRange([early, late], '2026-12-02', WARSAW)).toEqual({
      startHour: 7,
      endHour: 20,
    })
  })

  it('never goes past midnight', () => {
    const lateNight = appointment({
      startTime: '2026-12-02T22:30:00Z',
      endTime: '2026-12-02T23:30:00Z',
    })
    expect(gridRange([lateNight], '2026-12-02', WARSAW).endHour).toBe(24)
  })
})

describe('calendarColumns', () => {
  it('keeps the employee order and adds deleted employees with visits', () => {
    const columns = calendarColumns(
      [employee('emp-anna', 'Anna'), employee('emp-bart', 'Bart')],
      [
        appointment({ employeeId: 'emp-gone', employeeName: 'Celina' }),
        appointment({ employeeId: 'emp-anna' }),
        appointment({ employeeId: 'emp-gone', employeeName: 'Celina' }),
      ],
    )
    expect(columns).toEqual([
      { id: 'emp-anna', name: 'Anna' },
      { id: 'emp-bart', name: 'Bart' },
      { id: 'emp-gone', name: 'Celina' },
    ])
  })
})

describe('appointmentActions', () => {
  const start = Date.parse('2026-12-02T09:00:00Z')

  it('allows only cancelling before the start', () => {
    expect(appointmentActions(appointment({}), start - 1000)).toEqual({
      cancel: true,
      markAttendance: false,
    })
  })

  it('allows only marking attendance from the start', () => {
    expect(appointmentActions(appointment({}), start)).toEqual({
      cancel: false,
      markAttendance: true,
    })
  })

  it('allows nothing once the visit is finished', () => {
    expect(
      appointmentActions(appointment({ status: 'COMPLETED' }), start),
    ).toEqual({ cancel: false, markAttendance: false })
    expect(
      appointmentActions(appointment({ status: 'CANCELLED' }), start - 1000),
    ).toEqual({ cancel: false, markAttendance: false })
  })
})

describe('nowMinutes', () => {
  it('returns the local time only on the shown day', () => {
    const now = Date.parse('2026-12-02T10:42:00Z')
    expect(nowMinutes(now, '2026-12-02', WARSAW)).toBe(11 * 60 + 42)
    expect(nowMinutes(now, '2026-12-03', WARSAW)).toBeNull()
  })
})

describe('chooseDay', () => {
  it('keeps a valid day from the URL within five years', () => {
    expect(chooseDay('2026-12-05', '2026-12-02')).toEqual({
      date: '2026-12-05',
      firstDay: '2021-12-03',
      lastDay: '2031-12-01',
    })
  })

  it('falls back to today for a missing, broken or too distant day', () => {
    expect(chooseDay(null, '2026-12-02').date).toBe('2026-12-02')
    expect(chooseDay('2026-02-30', '2026-12-02').date).toBe('2026-12-02')
    expect(chooseDay('2040-01-01', '2026-12-02').date).toBe('2026-12-02')
  })
})

describe('isIsoDate', () => {
  it('accepts only real calendar days', () => {
    expect(isIsoDate('2026-12-02')).toBe(true)
    expect(isIsoDate('2026-02-30')).toBe(false)
    expect(isIsoDate('02.12.2026')).toBe(false)
    expect(isIsoDate(null)).toBe(false)
  })
})

describe('formatLongDay and daySummary', () => {
  it('formats the heading and counts visits without the cancelled ones', () => {
    expect(formatLongDay('2026-12-02')).toBe('Wednesday, 2 December 2026')
    expect(
      daySummary([
        appointment({ status: 'COMPLETED' }),
        appointment({ status: 'NO_SHOW' }),
        appointment({}),
        appointment({ status: 'CANCELLED' }),
      ]),
    ).toBe('3 visits · 1 completed · 1 no-show')
  })
})

describe('specialist filter', () => {
  const columns = [
    { id: 'emp-anna', name: 'Anna' },
    { id: 'emp-bart', name: 'Bart' },
    { id: 'emp-celina', name: 'Celina' },
  ]

  it('reads unique ids from the URL value', () => {
    expect(parseSpecialists('emp-anna,,emp-bart,emp-anna')).toEqual([
      'emp-anna',
      'emp-bart',
    ])
    expect(parseSpecialists(null)).toEqual([])
  })

  it('keeps the chosen columns in their usual order', () => {
    expect(visibleColumns(columns, ['emp-celina', 'emp-anna'])).toEqual([
      { id: 'emp-anna', name: 'Anna' },
      { id: 'emp-celina', name: 'Celina' },
    ])
  })

  it('shows everyone when nothing or only unknown ids are chosen', () => {
    expect(visibleColumns(columns, [])).toEqual(columns)
    expect(visibleColumns(columns, ['emp-gone'])).toEqual(columns)
  })
})
