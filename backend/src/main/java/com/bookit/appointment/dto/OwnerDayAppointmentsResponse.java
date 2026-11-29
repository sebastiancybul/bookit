package com.bookit.appointment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.List;

public record OwnerDayAppointmentsResponse(
        @Schema(example = "2026-12-05") LocalDate date,
        @Schema(example = "Europe/Warsaw") String timezone,
        List<OwnerAppointmentResponse> appointments) {
}
