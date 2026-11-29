package com.bookit.appointment.dto;

import com.bookit.appointment.entity.Appointment;
import com.bookit.appointment.entity.AppointmentStatus;
import com.bookit.appointment.entity.CancelledBy;
import com.bookit.business.service.BusinessService.AppointmentBusiness;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.UUID;

public record ClientAppointmentResponse(
        UUID id,
        AppointmentStatus status,
        @Schema(example = "2026-12-05T13:00:00Z") Instant startTime,
        @Schema(example = "2026-12-05T13:45:00Z") Instant endTime,
        String offeringName,
        long priceAmount,
        String currency,
        @Schema(types = {"string", "null"}) String clientNote,
        String employeeName,
        ClientAppointmentBusinessResponse business,
        boolean cancellable,
        @Schema(example = "2026-12-04T13:00:00Z") Instant freeCancellationUntil,
        @Schema(types = {"string", "null"}) CancelledBy cancelledBy) {

    public record ClientAppointmentBusinessResponse(
            String name,
            String slug,
            String street,
            String city,
            @Schema(example = "Europe/Warsaw") String timezone) {
    }

    public static ClientAppointmentResponse from(
            Appointment appointment, AppointmentBusiness business, String employeeName, Instant now) {
        int policyHours = business.freeCancellationHours();
        return new ClientAppointmentResponse(
                appointment.getId(),
                appointment.getStatus(),
                appointment.getStartTime(),
                appointment.getEndTime(),
                appointment.getOfferingName(),
                appointment.getPriceAmount(),
                appointment.getCurrency(),
                appointment.getClientNote(),
                employeeName,
                new ClientAppointmentBusinessResponse(
                        business.name(),
                        business.slug(),
                        business.street(),
                        business.city(),
                        business.zone().getId()),
                appointment.isCancellableByClient(now, policyHours),
                appointment.freeCancellationUntil(policyHours),
                appointment.getCancelledBy());
    }
}
