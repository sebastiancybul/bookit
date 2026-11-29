package com.bookit.appointment.dto;

import com.bookit.appointment.entity.Appointment;
import com.bookit.appointment.entity.AppointmentStatus;
import com.bookit.appointment.entity.CancelledBy;
import com.bookit.user.service.UserService.ClientContact;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.UUID;

public record OwnerAppointmentResponse(
        UUID id,
        AppointmentStatus status,
        @Schema(example = "2026-12-05T13:00:00Z") Instant startTime,
        @Schema(example = "2026-12-05T13:45:00Z") Instant endTime,
        UUID employeeId,
        String employeeName,
        String offeringName,
        long priceAmount,
        String currency,
        OwnerAppointmentClientResponse client,
        @Schema(types = {"string", "null"}) String clientNote,
        @Schema(types = {"string", "null"}) CancelledBy cancelledBy) {

    public record OwnerAppointmentClientResponse(
            String firstName,
            String lastName,
            @Schema(example = "+48500100200") String phone) {
    }

    public static OwnerAppointmentResponse from(Appointment appointment, String employeeName, ClientContact client) {
        return new OwnerAppointmentResponse(
                appointment.getId(),
                appointment.getStatus(),
                appointment.getStartTime(),
                appointment.getEndTime(),
                appointment.getEmployeeId(),
                employeeName,
                appointment.getOfferingName(),
                appointment.getPriceAmount(),
                appointment.getCurrency(),
                new OwnerAppointmentClientResponse(client.firstName(), client.lastName(), client.phone()),
                appointment.getClientNote(),
                appointment.getCancelledBy());
    }
}
