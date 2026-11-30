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
import com.bookit.appointment.repository.AppointmentRepository;
import com.bookit.business.service.BusinessService;
import com.bookit.business.service.BusinessService.BookingSettings;
import com.bookit.employee.service.EmployeeService;
import com.bookit.employee.service.EmployeeService.Employment;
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
class EmployeeAppointmentServiceImplTest {

    private static final UUID USER_ID = UUID.randomUUID();
    private static final UUID EMPLOYEE_ID = UUID.randomUUID();
    private static final UUID BUSINESS_ID = UUID.randomUUID();
    private static final UUID APPOINTMENT_ID = UUID.randomUUID();
    private static final UUID CLIENT_ID = UUID.randomUUID();
    private static final ZoneId WARSAW = ZoneId.of("Europe/Warsaw");
    private static final Instant START = Instant.parse("2026-12-01T09:00:00Z");
    private static final ClientContact CLIENT = new ClientContact("Ola", "Lis", "+48600300400");

    @Mock
    AppointmentRepository appointmentRepository;

    @Mock
    EmployeeService employeeService;

    @Mock
    BusinessService businessService;

    @Mock
    UserService userService;

    @Test
    void dayListsOnlyMyAppointmentsWithinTheBusinessDay() {
        givenEmployment();
        given(businessService.getBookingSettings(BUSINESS_ID)).willReturn(new BookingSettings(BUSINESS_ID, WARSAW, 15));
        given(appointmentRepository.findForBusinessEmployeeDay(
                BUSINESS_ID, EMPLOYEE_ID, Instant.parse("2026-11-30T23:00:00Z"), Instant.parse("2026-12-01T23:00:00Z")))
                .willReturn(List.of(appointment()));
        givenNamesForResponse();

        OwnerDayAppointmentsResponse day = service(START).listDay(USER_ID, LocalDate.of(2026, 12, 1));

        assertThat(day.date()).isEqualTo(LocalDate.of(2026, 12, 1));
        assertThat(day.timezone()).isEqualTo("Europe/Warsaw");
        assertThat(day.appointments()).extracting(OwnerAppointmentResponse::employeeName).containsExactly("Anna");
        assertThat(day.appointments().getFirst().client().phone()).isEqualTo("+48600300400");
    }

    @Test
    void dateMoreThanFiveYearsAwayIsRejectedBeforeQuerying() {
        givenEmployment();
        given(businessService.getBookingSettings(BUSINESS_ID)).willReturn(new BookingSettings(BUSINESS_ID, WARSAW, 15));

        assertThatThrownBy(() -> service(START).listDay(USER_ID, LocalDate.of(2031, 12, 2)))
                .isInstanceOf(InvalidFieldException.class);
        then(appointmentRepository).should(never()).findForBusinessEmployeeDay(any(), any(), any(), any());
    }

    @Test
    void userWhoIsNotAnActiveEmployeeGetsNotFoundBeforeAnyQuery() {
        given(employeeService.getMyEmployment(USER_ID))
                .willThrow(new ResourceNotFoundException("Employee of user", USER_ID));

        assertThatThrownBy(() -> service(START).listDay(USER_ID, LocalDate.of(2026, 12, 1)))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service(START).complete(USER_ID, APPOINTMENT_ID))
                .isInstanceOf(ResourceNotFoundException.class);
        then(appointmentRepository).shouldHaveNoInteractions();
    }

    @Test
    void appointmentOfAnotherEmployeeIsNotFound() {
        givenEmployment();
        given(appointmentRepository.findByIdAndEmployeeId(APPOINTMENT_ID, EMPLOYEE_ID)).willReturn(Optional.empty());

        assertThatThrownBy(() -> service(START).complete(USER_ID, APPOINTMENT_ID))
                .isInstanceOf(ResourceNotFoundException.class);
        then(appointmentRepository).should(never()).flush();
    }

    @Test
    void completeUsesTheClockFlushesAndReturnsTheNewStatus() {
        Appointment appointment = givenMyAppointment();
        givenNamesForResponse();

        OwnerAppointmentResponse response = service(START).complete(USER_ID, APPOINTMENT_ID);

        assertThat(appointment.getStatus()).isEqualTo(AppointmentStatus.COMPLETED);
        assertThat(response.status()).isEqualTo(AppointmentStatus.COMPLETED);
        then(appointmentRepository).should().flush();
    }

    @Test
    void noShowIsRecorded() {
        Appointment appointment = givenMyAppointment();
        givenNamesForResponse();

        OwnerAppointmentResponse response = service(START.plusSeconds(60)).markNoShow(USER_ID, APPOINTMENT_ID);

        assertThat(appointment.getStatus()).isEqualTo(AppointmentStatus.NO_SHOW);
        assertThat(response.status()).isEqualTo(AppointmentStatus.NO_SHOW);
    }

    @Test
    void brokenRuleIsRejectedWithoutFlushing() {
        Appointment appointment = givenMyAppointment();

        assertThatThrownBy(() -> service(START.minusSeconds(1)).complete(USER_ID, APPOINTMENT_ID))
                .isInstanceOfSatisfying(BusinessRuleException.class, ex -> {
                    assertThat(ex.getCode()).isEqualTo("APPOINTMENT_NOT_STARTED");
                    assertThat(ex.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT);
                });
        assertThat(appointment.getStatus()).isEqualTo(AppointmentStatus.CONFIRMED);
        then(appointmentRepository).should(never()).flush();
    }

    private EmployeeAppointmentServiceImpl service(Instant now) {
        return new EmployeeAppointmentServiceImpl(
                appointmentRepository,
                employeeService,
                businessService,
                new AppointmentResponseAssembler(employeeService, userService),
                Clock.fixed(now, ZoneOffset.UTC));
    }

    private void givenEmployment() {
        given(employeeService.getMyEmployment(USER_ID)).willReturn(new Employment(EMPLOYEE_ID, BUSINESS_ID));
    }

    private Appointment givenMyAppointment() {
        Appointment appointment = appointment();
        givenEmployment();
        given(appointmentRepository.findByIdAndEmployeeId(APPOINTMENT_ID, EMPLOYEE_ID))
                .willReturn(Optional.of(appointment));
        return appointment;
    }

    private void givenNamesForResponse() {
        given(employeeService.getDisplayNames(any())).willReturn(Map.of(EMPLOYEE_ID, "Anna"));
        given(userService.getClientContacts(any())).willReturn(Map.of(CLIENT_ID, CLIENT));
    }

    private static Appointment appointment() {
        BookableOffering offering = new BookableOffering(
                UUID.randomUUID(), BUSINESS_ID, "Men's haircut", 45, 0, 8000, "PLN");
        return Appointment.book(CLIENT_ID, EMPLOYEE_ID, offering, START, null, UUID.randomUUID());
    }
}
