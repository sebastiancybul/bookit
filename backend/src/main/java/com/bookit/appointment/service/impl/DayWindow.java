package com.bookit.appointment.service.impl;

import com.bookit.shared.error.InvalidFieldException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

record DayWindow(Instant from, Instant to) {

    static final int MAX_YEARS_AWAY = 5;

    static DayWindow of(LocalDate date, ZoneId zone, Clock clock) {
        LocalDate today = LocalDate.now(clock.withZone(zone));
        if (date.isBefore(today.minusYears(MAX_YEARS_AWAY)) || date.isAfter(today.plusYears(MAX_YEARS_AWAY))) {
            throw new InvalidFieldException("date", "Date must be within " + MAX_YEARS_AWAY + " years from today");
        }
        return new DayWindow(date.atStartOfDay(zone).toInstant(), date.plusDays(1).atStartOfDay(zone).toInstant());
    }
}
