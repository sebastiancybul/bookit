package com.bookit.appointment.controller;

import com.bookit.appointment.dto.OwnerAppointmentResponse;
import com.bookit.appointment.dto.OwnerDayAppointmentsResponse;
import com.bookit.appointment.service.OwnerAppointmentService;
import com.bookit.auth.security.CurrentUserId;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.LocalDate;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Owner appointments")
@RestController
@RequestMapping("/owner/business/appointments")
@RequiredArgsConstructor
public class OwnerAppointmentController {

    private final OwnerAppointmentService ownerAppointmentService;

    @ApiResponse(responseCode = "200", description = "Appointments starting on this day in the business time zone")
    @ApiResponse(
            responseCode = "404",
            description = "The current user has no business",
            content = @Content(
                    mediaType = "application/problem+json",
                    schema = @Schema(implementation = ProblemDetail.class)))
    @GetMapping(version = "1")
    public OwnerDayAppointmentsResponse getDayAppointments(
            @CurrentUserId UUID userId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(required = false) UUID employeeId) {
        return ownerAppointmentService.listDay(userId, date, employeeId);
    }

    @ApiResponse(responseCode = "200", description = "Appointment cancelled by the business")
    @ApiResponse(
            responseCode = "404",
            description = "No appointment with this id belongs to the current owner's business",
            content = @Content(
                    mediaType = "application/problem+json",
                    schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "409",
            description = "code APPOINTMENT_NOT_CONFIRMED: the appointment is no longer confirmed; "
                    + "code CONCURRENT_UPDATE: the appointment was changed at the same time",
            content = @Content(
                    mediaType = "application/problem+json",
                    schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "422",
            description = "code APPOINTMENT_ALREADY_STARTED: an appointment can be cancelled only before it starts",
            content = @Content(
                    mediaType = "application/problem+json",
                    schema = @Schema(implementation = ProblemDetail.class)))
    @PostMapping(path = "/{id}/cancel", version = "1")
    public OwnerAppointmentResponse cancelAppointment(@CurrentUserId UUID userId, @PathVariable UUID id) {
        return ownerAppointmentService.cancel(userId, id);
    }

    @ApiResponse(responseCode = "200", description = "Appointment marked as completed")
    @ApiResponse(
            responseCode = "404",
            description = "No appointment with this id belongs to the current owner's business",
            content = @Content(
                    mediaType = "application/problem+json",
                    schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "409",
            description = "code APPOINTMENT_NOT_CONFIRMED: the appointment is no longer confirmed; "
                    + "code CONCURRENT_UPDATE: the appointment was changed at the same time",
            content = @Content(
                    mediaType = "application/problem+json",
                    schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "422",
            description = "code APPOINTMENT_NOT_STARTED: attendance can be marked only from the start",
            content = @Content(
                    mediaType = "application/problem+json",
                    schema = @Schema(implementation = ProblemDetail.class)))
    @PostMapping(path = "/{id}/complete", version = "1")
    public OwnerAppointmentResponse completeAppointment(@CurrentUserId UUID userId, @PathVariable UUID id) {
        return ownerAppointmentService.complete(userId, id);
    }

    @ApiResponse(responseCode = "200", description = "Appointment marked as a no-show")
    @ApiResponse(
            responseCode = "404",
            description = "No appointment with this id belongs to the current owner's business",
            content = @Content(
                    mediaType = "application/problem+json",
                    schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "409",
            description = "code APPOINTMENT_NOT_CONFIRMED: the appointment is no longer confirmed; "
                    + "code CONCURRENT_UPDATE: the appointment was changed at the same time",
            content = @Content(
                    mediaType = "application/problem+json",
                    schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "422",
            description = "code APPOINTMENT_NOT_STARTED: attendance can be marked only from the start",
            content = @Content(
                    mediaType = "application/problem+json",
                    schema = @Schema(implementation = ProblemDetail.class)))
    @PostMapping(path = "/{id}/no-show", version = "1")
    public OwnerAppointmentResponse markAppointmentNoShow(@CurrentUserId UUID userId, @PathVariable UUID id) {
        return ownerAppointmentService.markNoShow(userId, id);
    }
}
