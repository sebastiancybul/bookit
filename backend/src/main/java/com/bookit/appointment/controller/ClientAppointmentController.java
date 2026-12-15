package com.bookit.appointment.controller;

import com.bookit.appointment.dto.AppointmentResponse;
import com.bookit.appointment.dto.ClientAppointmentResponse;
import com.bookit.appointment.dto.ClientAppointmentScope;
import com.bookit.appointment.dto.CreateAppointmentRequest;
import com.bookit.appointment.service.BookingService;
import com.bookit.appointment.service.BookingService.BookingResult;
import com.bookit.appointment.service.ClientAppointmentService;
import com.bookit.auth.security.CurrentUserId;
import com.bookit.shared.web.PageResponse;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Appointments")
@RestController
@RequiredArgsConstructor
public class ClientAppointmentController {

    private final BookingService bookingService;
    private final ClientAppointmentService clientAppointmentService;

    @ApiResponse(responseCode = "201", description = "Appointment booked")
    @ApiResponse(responseCode = "200", description = "Same request repeated with the same Idempotency-Key")
    @ApiResponse(
            responseCode = "409",
            description = "code SLOT_TAKEN: the time is no longer free for this employee; "
                    + "code CLIENT_OVERLAP: the client already has another appointment at this time; "
                    + "code CONCURRENT_UPDATE: the booking collided with another one, try again",
            content = @Content(
                    mediaType = "application/problem+json",
                    schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "422",
            description = "code IDEMPOTENCY_KEY_REUSED: this Idempotency-Key was already used for a different booking",
            content = @Content(
                    mediaType = "application/problem+json",
                    schema = @Schema(implementation = ProblemDetail.class)))
    @PostMapping(path = "/appointments", version = "1")
    public ResponseEntity<AppointmentResponse> bookAppointment(
            @CurrentUserId UUID clientId,
            @RequestHeader("Idempotency-Key") UUID idempotencyKey,
            @Valid @RequestBody CreateAppointmentRequest request) {
        BookingResult result = bookingService.book(clientId, idempotencyKey, request);
        HttpStatus status = result.created() ? HttpStatus.CREATED : HttpStatus.OK;
        return ResponseEntity.status(status).body(result.appointment());
    }

    @GetMapping(path = "/me/appointments", version = "1")
    public PageResponse<ClientAppointmentResponse> listMyAppointments(
            @CurrentUserId UUID clientId,
            @RequestParam ClientAppointmentScope scope,
            @RequestParam(defaultValue = "0") @Min(0) @Max(10_000) int page) {
        return clientAppointmentService.list(clientId, scope, page);
    }

    @ApiResponse(responseCode = "200", description = "Appointment cancelled")
    @ApiResponse(
            responseCode = "404",
            description = "No appointment with this id belongs to the current client",
            content = @Content(
                    mediaType = "application/problem+json",
                    schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "409",
            description = "code APPOINTMENT_NOT_CANCELLABLE: the appointment is no longer confirmed; "
                    + "code CONCURRENT_UPDATE: the appointment was changed at the same time",
            content = @Content(
                    mediaType = "application/problem+json",
                    schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "422",
            description = "code CANCELLATION_DEADLINE_PASSED: the free cancellation period has ended",
            content = @Content(
                    mediaType = "application/problem+json",
                    schema = @Schema(implementation = ProblemDetail.class)))
    @PostMapping(path = "/appointments/{id}/cancel", version = "1")
    public ClientAppointmentResponse cancelMyAppointment(@CurrentUserId UUID clientId, @PathVariable UUID id) {
        return clientAppointmentService.cancel(clientId, id);
    }
}
