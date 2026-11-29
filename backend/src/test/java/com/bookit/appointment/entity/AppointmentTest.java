package com.bookit.appointment.entity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.bookit.offering.service.OfferingService.BookableOffering;
import com.bookit.shared.error.BusinessRuleException;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class AppointmentTest {

    private static final Instant START = Instant.parse("2026-12-05T13:00:00Z");
    private static final int POLICY_HOURS = 24;
    private static final Instant DEADLINE = Instant.parse("2026-12-04T13:00:00Z");

    @Test
    void freeCancellationEndsThePolicyHoursBeforeTheStart() {
        assertThat(appointment().freeCancellationUntil(POLICY_HOURS)).isEqualTo(DEADLINE);
        assertThat(appointment().freeCancellationUntil(0)).isEqualTo(START);
    }

    @Test
    void clientCancelsBeforeTheDeadline() {
        Appointment appointment = appointment();
        Instant now = DEADLINE.minusSeconds(1);

        assertThat(appointment.isCancellableByClient(now, POLICY_HOURS)).isTrue();
        appointment.cancelByClient(now, POLICY_HOURS);

        assertThat(appointment.getStatus()).isEqualTo(AppointmentStatus.CANCELLED);
        assertThat(appointment.getCancelledAt()).isEqualTo(now);
        assertThat(appointment.getCancelledBy()).isEqualTo(CancelledBy.CLIENT);
        assertThat(appointment.isCancellableByClient(now, POLICY_HOURS)).isFalse();
    }

    @Test
    void deadlineItselfIsAlreadyTooLate() {
        Appointment appointment = appointment();

        assertThat(appointment.isCancellableByClient(DEADLINE, POLICY_HOURS)).isFalse();
        assertThatThrownBy(() -> appointment.cancelByClient(DEADLINE, POLICY_HOURS))
                .isInstanceOfSatisfying(BusinessRuleException.class, ex -> {
                    assertThat(ex.getCode()).isEqualTo("CANCELLATION_DEADLINE_PASSED");
                    assertThat(ex.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT);
                });
        assertThat(appointment.getStatus()).isEqualTo(AppointmentStatus.CONFIRMED);
        assertThat(appointment.getCancelledAt()).isNull();
    }

    @Test
    void zeroHourPolicyAllowsCancellingUntilTheStartButNotDuringTheVisit() {
        Appointment appointment = appointment();

        assertThat(appointment.isCancellableByClient(START.minusSeconds(1), 0)).isTrue();
        assertThat(appointment.isCancellableByClient(START, 0)).isFalse();
        assertThat(appointment.isCancellableByClient(START.plus(Duration.ofMinutes(10)), 0)).isFalse();
    }

    @Test
    void cancelledAppointmentCannotBeCancelledAgainEvenAfterTheDeadline() {
        Appointment appointment = appointment();
        appointment.cancelByClient(DEADLINE.minus(Duration.ofDays(2)), POLICY_HOURS);
        Instant firstCancel = appointment.getCancelledAt();

        assertThatThrownBy(() -> appointment.cancelByClient(START.plus(Duration.ofDays(1)), POLICY_HOURS))
                .isInstanceOfSatisfying(BusinessRuleException.class, ex -> {
                    assertThat(ex.getCode()).isEqualTo("APPOINTMENT_NOT_CANCELLABLE");
                    assertThat(ex.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                });
        assertThat(appointment.getCancelledAt()).isEqualTo(firstCancel);
    }

    @Test
    void businessCancelsAfterTheClientDeadlineUntilTheStart() {
        Appointment appointment = appointment();
        Instant now = START.minusSeconds(1);

        assertThat(appointment.isCancellableByClient(now, POLICY_HOURS)).isFalse();
        appointment.cancelByBusiness(now);

        assertThat(appointment.getStatus()).isEqualTo(AppointmentStatus.CANCELLED);
        assertThat(appointment.getCancelledAt()).isEqualTo(now);
        assertThat(appointment.getCancelledBy()).isEqualTo(CancelledBy.BUSINESS);
    }

    @Test
    void businessCannotCancelOnceTheVisitStarted() {
        Appointment appointment = appointment();

        assertRejected(
                () -> appointment.cancelByBusiness(START),
                HttpStatus.UNPROCESSABLE_CONTENT,
                "APPOINTMENT_ALREADY_STARTED");
        assertThat(appointment.getStatus()).isEqualTo(AppointmentStatus.CONFIRMED);
        assertThat(appointment.getCancelledAt()).isNull();
    }

    @Test
    void attendanceCanBeMarkedFromTheStart() {
        Appointment completed = appointment();
        Appointment noShow = appointment();

        completed.complete(START);
        noShow.markNoShow(START.plus(Duration.ofHours(3)));

        assertThat(completed.getStatus()).isEqualTo(AppointmentStatus.COMPLETED);
        assertThat(noShow.getStatus()).isEqualTo(AppointmentStatus.NO_SHOW);
        assertThat(completed.getCancelledAt()).isNull();
    }

    @Test
    void attendanceCannotBeMarkedBeforeTheStart() {
        Appointment appointment = appointment();
        Instant now = START.minusSeconds(1);

        assertRejected(() -> appointment.complete(now), HttpStatus.UNPROCESSABLE_CONTENT, "APPOINTMENT_NOT_STARTED");
        assertRejected(() -> appointment.markNoShow(now), HttpStatus.UNPROCESSABLE_CONTENT, "APPOINTMENT_NOT_STARTED");
        assertThat(appointment.getStatus()).isEqualTo(AppointmentStatus.CONFIRMED);
    }

    @Test
    void finishedAppointmentRejectsEveryBusinessActionWithStatusBeforeTime() {
        Appointment completed = appointment();
        completed.complete(START);
        Appointment cancelled = appointment();
        cancelled.cancelByClient(DEADLINE.minusSeconds(1), POLICY_HOURS);

        Instant beforeStart = START.minusSeconds(1);
        assertRejected(() -> completed.cancelByBusiness(beforeStart), HttpStatus.CONFLICT, "APPOINTMENT_NOT_CONFIRMED");
        assertRejected(() -> completed.markNoShow(START), HttpStatus.CONFLICT, "APPOINTMENT_NOT_CONFIRMED");
        assertRejected(() -> cancelled.complete(beforeStart), HttpStatus.CONFLICT, "APPOINTMENT_NOT_CONFIRMED");
        assertThat(completed.getStatus()).isEqualTo(AppointmentStatus.COMPLETED);
        assertThat(cancelled.getCancelledBy()).isEqualTo(CancelledBy.CLIENT);
    }

    private static void assertRejected(ThrowingCallable action, HttpStatus status, String code) {
        assertThatThrownBy(action).isInstanceOfSatisfying(BusinessRuleException.class, ex -> {
            assertThat(ex.getCode()).isEqualTo(code);
            assertThat(ex.getStatus()).isEqualTo(status);
        });
    }

    private static Appointment appointment() {
        BookableOffering offering = new BookableOffering(
                UUID.randomUUID(), UUID.randomUUID(), "Men's haircut", 45, 0, 8000, "PLN");
        return Appointment.book(UUID.randomUUID(), UUID.randomUUID(), offering, START, null, UUID.randomUUID());
    }
}
