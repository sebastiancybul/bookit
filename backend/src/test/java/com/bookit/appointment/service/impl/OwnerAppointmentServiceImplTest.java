package com.bookit.appointment.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;

import com.bookit.appointment.dto.OwnerAppointmentResponse;
import com.bookit.appointment.dto.OwnerDayAppointmentsResponse;
import com.bookit.appointment.entity.Appointment;
import com.bookit.appointment.entity.AppointmentStatus;
import com.bookit.appointment.entity.CancelledBy;
import com.bookit.appointment.repository.AppointmentRepository;
import com.bookit.business.service.BusinessService;
import com.bookit.business.service.BusinessService.BookingSettings;
import com.bookit.employee.service.EmployeeService;
import com.bookit.offering.service.OfferingService.BookableOffering;
import com.bookit.shared.error.BusinessRuleException;
import com.bookit.shared.error.InvalidFieldException;
import com.bookit.shared.error.ResourceNotFoundException;
import com.bookit.user.service.UserService;
import com.bookit.user.service.UserService.ClientContact;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

@ExtendWith(MockitoExtension.class)
class OwnerAppointmentServiceImplTest {

    private static final UUID OWNER_ID = UUID.randomUUID();
    private static final UUID BUSINESS_ID = UUID.randomUUID();
    private static final UUID APPOINTMENT_ID = UUID.randomUUID();
    private static final UUID ANNA_ID = UUID.randomUUID();
    private static final UUID BART_ID = UUID.randomUUID();
    private static final UUID CLIENT_ID = UUID.randomUUID();
    private static final ZoneId WARSAW = ZoneId.of("Europe/Warsaw");
    private static final Instant START = Instant.parse("2026-12-01T09:00:00Z");
    private static final ClientContact CLIENT = new ClientContact("Ola", "Lis", "+48600300400");

    @Mock
    AppointmentRepository appointmentRepository;

    @Mock
    BusinessService businessService;

    @Mock
    EmployeeService employeeService;

    @Mock
    UserService userService;

    @Test
    void dayBoundsAreMidnightToMidnightInTheBusinessZone() {
        givenMyBusiness();
        Appointment first = appointment(ANNA_ID, START);
        Appointment second = appointment(BART_ID, START.plusSeconds(3600));
        given(appointmentRepository.findForBusinessDay(
                BUSINESS_ID, Instant.parse("2026-11-30T23:00:00Z"), Instant.parse("2026-12-01T23:00:00Z")))
                .willReturn(List.of(first, second));
        given(employeeService.getDisplayNames(any())).willReturn(Map.of(ANNA_ID, "Anna", BART_ID, "Bart"));
        given(userService.getClientContacts(any())).willReturn(Map.of(CLIENT_ID, CLIENT));

        OwnerDayAppointmentsResponse day = service(START).listDay(OWNER_ID, LocalDate.of(2026, 12, 1), null);

        assertThat(day.date()).isEqualTo(LocalDate.of(2026, 12, 1));
        assertThat(day.timezone()).isEqualTo("Europe/Warsaw");
        assertThat(day.appointments()).extracting(OwnerAppointmentResponse::employeeName)
                .containsExactly("Anna", "Bart");
        assertThat(day.appointments().getFirst().client().phone()).isEqualTo("+48600300400");
    }

    @Test
    void daylightSavingStartDayIsTwentyThreeHoursLong() {
        givenMyBusiness();

        service(START).listDay(OWNER_ID, LocalDate.of(2027, 3, 28), null);

        then(appointmentRepository).should().findForBusinessDay(
                BUSINESS_ID, Instant.parse("2027-03-27T23:00:00Z"), Instant.parse("2027-03-28T22:00:00Z"));
    }

    @Test
    void dateMoreThanFiveYearsAwayIsRejectedBeforeQuerying() {
        givenMyBusiness();

        service(START).listDay(OWNER_ID, LocalDate.of(2031, 12, 1), null);
        assertThatThrownBy(() -> service(START).listDay(OWNER_ID, LocalDate.of(2031, 12, 2), null))
                .isInstanceOf(InvalidFieldException.class);
        assertThatThrownBy(() -> service(START).listDay(OWNER_ID, LocalDate.MAX, null))
                .isInstanceOf(InvalidFieldException.class);
        assertThatThrownBy(() -> service(START).listDay(OWNER_ID, LocalDate.of(2021, 11, 30), null))
                .isInstanceOf(InvalidFieldException.class);
        then(appointmentRepository).should().findForBusinessDay(any(), any(), any());
    }

    @Test
    void employeeFilterUsesTheFilteredQuery() {
        givenMyBusiness();

        service(START).listDay(OWNER_ID, LocalDate.of(2026, 12, 1), ANNA_ID);

        then(appointmentRepository).should().findForBusinessEmployeeDay(
                BUSINESS_ID, ANNA_ID, Instant.parse("2026-11-30T23:00:00Z"), Instant.parse("2026-12-01T23:00:00Z"));
        then(appointmentRepository).should(never()).findForBusinessDay(any(), any(), any());
    }

    @Test
    void appointmentOfAnotherBusinessIsNotFound() {
        given(businessService.getMyBusinessId(OWNER_ID)).willReturn(BUSINESS_ID);
        given(appointmentRepository.findByIdAndBusinessId(APPOINTMENT_ID, BUSINESS_ID)).willReturn(Optional.empty());

        assertThatThrownBy(() -> service(START).complete(OWNER_ID, APPOINTMENT_ID))
                .isInstanceOf(ResourceNotFoundException.class);
        then(appointmentRepository).should(never()).flush();
    }

    @Test
    void completeUsesTheClockFlushesAndReturnsTheNewStatus() {
        Appointment appointment = givenAppointmentOfMyBusiness();
        givenNamesForResponse();

        OwnerAppointmentResponse response = service(START).complete(OWNER_ID, APPOINTMENT_ID);

        assertThat(appointment.getStatus()).isEqualTo(AppointmentStatus.COMPLETED);
        assertThat(response.status()).isEqualTo(AppointmentStatus.COMPLETED);
        assertThat(response.employeeName()).isEqualTo("Anna");
        then(appointmentRepository).should().flush();
    }

    @Test
    void cancelBeforeTheStartIsRecordedAsCancelledByTheBusiness() {
        givenAppointmentOfMyBusiness();
        givenNamesForResponse();

        OwnerAppointmentResponse response = service(START.minusSeconds(1)).cancel(OWNER_ID, APPOINTMENT_ID);

        assertThat(response.status()).isEqualTo(AppointmentStatus.CANCELLED);
        assertThat(response.cancelledBy()).isEqualTo(CancelledBy.BUSINESS);
    }

    @Test
    void brokenRuleIsRejectedWithoutFlushing() {
        Appointment appointment = givenAppointmentOfMyBusiness();

        assertThatThrownBy(() -> service(START.minusSeconds(1)).markNoShow(OWNER_ID, APPOINTMENT_ID))
                .isInstanceOfSatisfying(BusinessRuleException.class, ex -> {
                    assertThat(ex.getCode()).isEqualTo("APPOINTMENT_NOT_STARTED");
                    assertThat(ex.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT);
                });
        assertThat(appointment.getStatus()).isEqualTo(AppointmentStatus.CONFIRMED);
        then(appointmentRepository).should(never()).flush();
    }

    private OwnerAppointmentServiceImpl service(Instant now) {
        return new OwnerAppointmentServiceImpl(
                appointmentRepository,
                businessService,
                new AppointmentResponseAssembler(employeeService, userService),
                Clock.fixed(now, ZoneOffset.UTC));
    }

    private void givenMyBusiness() {
        given(businessService.getMyBusinessId(OWNER_ID)).willReturn(BUSINESS_ID);
        given(businessService.getBookingSettings(BUSINESS_ID)).willReturn(new BookingSettings(BUSINESS_ID, WARSAW, 15));
    }

    private Appointment givenAppointmentOfMyBusiness() {
        Appointment appointment = appointment(ANNA_ID, START);
        given(businessService.getMyBusinessId(OWNER_ID)).willReturn(BUSINESS_ID);
        given(appointmentRepository.findByIdAndBusinessId(APPOINTMENT_ID, BUSINESS_ID))
                .willReturn(Optional.of(appointment));
        return appointment;
    }

    private void givenNamesForResponse() {
        given(employeeService.getDisplayNames(List.of(ANNA_ID))).willReturn(Map.of(ANNA_ID, "Anna"));
        given(userService.getClientContacts(List.of(CLIENT_ID))).willReturn(Map.of(CLIENT_ID, CLIENT));
    }

    private static Appointment appointment(UUID employeeId, Instant start) {
        BookableOffering offering = new BookableOffering(
                UUID.randomUUID(), BUSINESS_ID, "Men's haircut", 45, 0, 8000, "PLN");
        return Appointment.book(CLIENT_ID, employeeId, offering, start, null, UUID.randomUUID());
    }
}
