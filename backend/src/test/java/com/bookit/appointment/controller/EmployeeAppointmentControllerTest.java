package com.bookit.appointment.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verifyNoInteractions;

import com.bookit.appointment.dto.OwnerAppointmentResponse;
import com.bookit.appointment.dto.OwnerAppointmentResponse.OwnerAppointmentClientResponse;
import com.bookit.appointment.dto.OwnerDayAppointmentsResponse;
import com.bookit.appointment.entity.AppointmentStatus;
import com.bookit.appointment.service.EmployeeAppointmentService;
import com.bookit.auth.config.JwtConfig;
import com.bookit.auth.config.SecurityConfig;
import com.bookit.auth.controller.CsrfController;
import com.bookit.auth.security.ProblemDetailSecurityHandler;
import com.bookit.auth.security.TestTokens;
import com.bookit.shared.error.BusinessRuleException;
import com.bookit.shared.error.ResourceNotFoundException;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

@WebMvcTest(controllers = {EmployeeAppointmentController.class, CsrfController.class})
@Import({SecurityConfig.class, JwtConfig.class, ProblemDetailSecurityHandler.class})
class EmployeeAppointmentControllerTest {

    private static final String URL = "/api/v1/employee/appointments";
    private static final UUID USER_ID = UUID.randomUUID();
    private static final LocalDate DAY = LocalDate.of(2026, 12, 1);

    @Autowired
    MockMvcTester mvc;

    @Autowired
    JwtEncoder jwtEncoder;

    @MockitoBean
    EmployeeAppointmentService employeeAppointmentService;

    @MockitoBean
    UserDetailsService userDetailsService;

    @Test
    void userWithoutEmployeeRoleIsForbidden() {
        Cookie owner = TestTokens.accessTokenCookie(jwtEncoder, USER_ID, "ROLE_CLIENT", "ROLE_OWNER");

        assertThat(mvc.get().uri(URL + "?date=2026-12-01").cookie(owner)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(action(owner, UUID.randomUUID().toString(), "complete", true)).hasStatus(HttpStatus.FORBIDDEN);
        verifyNoInteractions(employeeAppointmentService);
    }

    @Test
    void anonymousUserIsUnauthorized() {
        assertThat(mvc.get().uri(URL + "?date=2026-12-01")).hasStatus(HttpStatus.UNAUTHORIZED);
        verifyNoInteractions(employeeAppointmentService);
    }

    @Test
    void dayPassesUserAndDateAndExposesOnlyThePhone() {
        given(employeeAppointmentService.listDay(USER_ID, DAY)).willReturn(new OwnerDayAppointmentsResponse(
                DAY, "Europe/Warsaw", List.of(appointment(AppointmentStatus.CONFIRMED))));

        assertThat(mvc.get().uri(URL + "?date=2026-12-01").cookie(employeeToken()))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    assertThat(json).extractingPath("$.timezone").isEqualTo("Europe/Warsaw");
                    assertThat(json).extractingPath("$.appointments[0].client.phone").isEqualTo("+48600300400");
                    assertThat(json).doesNotHavePath("$.appointments[0].client.email");
                });
    }

    @Test
    void missingOrNonIsoDateReturns400() {
        assertThat(mvc.get().uri(URL).cookie(employeeToken())).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(mvc.get().uri(URL + "?date=01.12.2026").cookie(employeeToken()))
                .hasStatus(HttpStatus.BAD_REQUEST);
        verifyNoInteractions(employeeAppointmentService);
    }

    @Test
    void eachActionCallsItsServiceMethodAndReturnsTheAppointment() {
        UUID id = UUID.randomUUID();
        given(employeeAppointmentService.complete(USER_ID, id)).willReturn(appointment(AppointmentStatus.COMPLETED));
        given(employeeAppointmentService.markNoShow(USER_ID, id)).willReturn(appointment(AppointmentStatus.NO_SHOW));

        assertThat(action(employeeToken(), id.toString(), "complete", true))
                .hasStatusOk().bodyJson().extractingPath("$.status").isEqualTo("COMPLETED");
        assertThat(action(employeeToken(), id.toString(), "no-show", true))
                .hasStatusOk().bodyJson().extractingPath("$.status").isEqualTo("NO_SHOW");
    }

    @Test
    void employeeCannotCancel() {
        assertThat(action(employeeToken(), UUID.randomUUID().toString(), "cancel", true))
                .hasStatus(HttpStatus.NOT_FOUND);
        verifyNoInteractions(employeeAppointmentService);
    }

    @Test
    void actionNeedsCsrfAndUuid() {
        assertThat(action(employeeToken(), UUID.randomUUID().toString(), "complete", false))
                .hasStatus(HttpStatus.FORBIDDEN);
        assertThat(action(employeeToken(), "abc", "complete", true)).hasStatus(HttpStatus.BAD_REQUEST);
        verifyNoInteractions(employeeAppointmentService);
    }

    @Test
    void actionErrorsKeepTheirStatusAndCode() {
        UUID notMine = UUID.randomUUID();
        UUID finished = UUID.randomUUID();
        UUID early = UUID.randomUUID();
        given(employeeAppointmentService.complete(USER_ID, notMine))
                .willThrow(new ResourceNotFoundException("Appointment", notMine));
        given(employeeAppointmentService.markNoShow(USER_ID, finished))
                .willThrow(new BusinessRuleException("APPOINTMENT_NOT_CONFIRMED", "No longer confirmed"));
        given(employeeAppointmentService.complete(USER_ID, early)).willThrow(new BusinessRuleException(
                HttpStatus.UNPROCESSABLE_CONTENT, "APPOINTMENT_NOT_STARTED", "Not started"));

        assertThat(action(employeeToken(), notMine.toString(), "complete", true)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(action(employeeToken(), finished.toString(), "no-show", true))
                .hasStatus(HttpStatus.CONFLICT)
                .bodyJson().extractingPath("$.code").isEqualTo("APPOINTMENT_NOT_CONFIRMED");
        assertThat(action(employeeToken(), early.toString(), "complete", true))
                .hasStatus(HttpStatus.UNPROCESSABLE_CONTENT)
                .bodyJson().extractingPath("$.code").isEqualTo("APPOINTMENT_NOT_STARTED");
    }

    private MvcTestResult action(Cookie token, String id, String name, boolean withCsrf) {
        var request = mvc.post().uri(URL + "/" + id + "/" + name).cookie(token);
        if (withCsrf) {
            Cookie xsrf = mvc.get().uri("/api/v1/csrf").exchange().getResponse().getCookie("XSRF-TOKEN");
            request = request.cookie(xsrf).header("X-XSRF-TOKEN", xsrf.getValue());
        }
        return request.exchange();
    }

    private Cookie employeeToken() {
        return TestTokens.accessTokenCookie(jwtEncoder, USER_ID, "ROLE_CLIENT", "ROLE_EMPLOYEE");
    }

    private static OwnerAppointmentResponse appointment(AppointmentStatus status) {
        return new OwnerAppointmentResponse(
                UUID.randomUUID(), status,
                Instant.parse("2026-12-01T09:00:00Z"), Instant.parse("2026-12-01T09:45:00Z"),
                UUID.randomUUID(), "Anna", "Men's haircut", 8000, "PLN",
                new OwnerAppointmentClientResponse("Ola", "Lis", "+48600300400"),
                null, null);
    }
}
