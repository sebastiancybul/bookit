package com.bookit.appointment.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.verifyNoInteractions;

import com.bookit.appointment.dto.OwnerAppointmentResponse;
import com.bookit.appointment.dto.OwnerAppointmentResponse.OwnerAppointmentClientResponse;
import com.bookit.appointment.dto.OwnerDayAppointmentsResponse;
import com.bookit.appointment.entity.AppointmentStatus;
import com.bookit.appointment.service.OwnerAppointmentService;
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

@WebMvcTest(controllers = {OwnerAppointmentController.class, CsrfController.class})
@Import({SecurityConfig.class, JwtConfig.class, ProblemDetailSecurityHandler.class})
class OwnerAppointmentControllerTest {

    private static final String URL = "/api/v1/owner/business/appointments";
    private static final UUID OWNER_ID = UUID.randomUUID();
    private static final UUID EMPLOYEE_ID = UUID.randomUUID();
    private static final LocalDate DAY = LocalDate.of(2026, 12, 1);

    @Autowired
    MockMvcTester mvc;

    @Autowired
    JwtEncoder jwtEncoder;

    @MockitoBean
    OwnerAppointmentService ownerAppointmentService;

    @MockitoBean
    UserDetailsService userDetailsService;

    @Test
    void userWithoutOwnerRoleIsForbidden() {
        Cookie client = TestTokens.accessTokenCookie(jwtEncoder, OWNER_ID, "ROLE_CLIENT");

        assertThat(mvc.get().uri(URL + "?date=2026-12-01").cookie(client)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(action(client, UUID.randomUUID().toString(), "complete", true)).hasStatus(HttpStatus.FORBIDDEN);
        verifyNoInteractions(ownerAppointmentService);
    }

    @Test
    void dayPassesOwnerDateAndOptionalEmployeeAndExposesOnlyThePhone() {
        OwnerDayAppointmentsResponse day = new OwnerDayAppointmentsResponse(
                DAY, "Europe/Warsaw", List.of(appointment(AppointmentStatus.CONFIRMED)));
        given(ownerAppointmentService.listDay(OWNER_ID, DAY, null)).willReturn(day);
        given(ownerAppointmentService.listDay(OWNER_ID, DAY, EMPLOYEE_ID)).willReturn(day);

        assertThat(mvc.get().uri(URL + "?date=2026-12-01").cookie(ownerToken()))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    assertThat(json).extractingPath("$.timezone").isEqualTo("Europe/Warsaw");
                    assertThat(json).extractingPath("$.appointments[0].client.phone").isEqualTo("+48600300400");
                    assertThat(json).doesNotHavePath("$.appointments[0].client.email");
                });
        assertThat(mvc.get().uri(URL + "?date=2026-12-01&employeeId=" + EMPLOYEE_ID).cookie(ownerToken()))
                .hasStatusOk();

        then(ownerAppointmentService).should().listDay(OWNER_ID, DAY, null);
        then(ownerAppointmentService).should().listDay(OWNER_ID, DAY, EMPLOYEE_ID);
    }

    @Test
    void missingOrNonIsoDateReturns400() {
        assertThat(mvc.get().uri(URL).cookie(ownerToken())).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(mvc.get().uri(URL + "?date=01.12.2026").cookie(ownerToken())).hasStatus(HttpStatus.BAD_REQUEST);
        verifyNoInteractions(ownerAppointmentService);
    }

    @Test
    void eachActionCallsItsServiceMethodAndReturnsTheAppointment() {
        UUID id = UUID.randomUUID();
        given(ownerAppointmentService.cancel(OWNER_ID, id)).willReturn(appointment(AppointmentStatus.CANCELLED));
        given(ownerAppointmentService.complete(OWNER_ID, id)).willReturn(appointment(AppointmentStatus.COMPLETED));
        given(ownerAppointmentService.markNoShow(OWNER_ID, id)).willReturn(appointment(AppointmentStatus.NO_SHOW));

        assertThat(action(ownerToken(), id.toString(), "cancel", true))
                .hasStatusOk().bodyJson().extractingPath("$.status").isEqualTo("CANCELLED");
        assertThat(action(ownerToken(), id.toString(), "complete", true))
                .hasStatusOk().bodyJson().extractingPath("$.status").isEqualTo("COMPLETED");
        assertThat(action(ownerToken(), id.toString(), "no-show", true))
                .hasStatusOk().bodyJson().extractingPath("$.status").isEqualTo("NO_SHOW");
    }

    @Test
    void actionNeedsCsrfAndUuid() {
        assertThat(action(ownerToken(), UUID.randomUUID().toString(), "cancel", false))
                .hasStatus(HttpStatus.FORBIDDEN);
        assertThat(action(ownerToken(), "abc", "cancel", true)).hasStatus(HttpStatus.BAD_REQUEST);
        verifyNoInteractions(ownerAppointmentService);
    }

    @Test
    void actionErrorsKeepTheirStatusAndCode() {
        UUID notMine = UUID.randomUUID();
        UUID finished = UUID.randomUUID();
        UUID early = UUID.randomUUID();
        given(ownerAppointmentService.cancel(OWNER_ID, notMine))
                .willThrow(new ResourceNotFoundException("Appointment", notMine));
        given(ownerAppointmentService.cancel(OWNER_ID, finished))
                .willThrow(new BusinessRuleException("APPOINTMENT_NOT_CONFIRMED", "No longer confirmed"));
        given(ownerAppointmentService.complete(OWNER_ID, early)).willThrow(new BusinessRuleException(
                HttpStatus.UNPROCESSABLE_CONTENT, "APPOINTMENT_NOT_STARTED", "Not started"));

        assertThat(action(ownerToken(), notMine.toString(), "cancel", true)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(action(ownerToken(), finished.toString(), "cancel", true))
                .hasStatus(HttpStatus.CONFLICT)
                .bodyJson().extractingPath("$.code").isEqualTo("APPOINTMENT_NOT_CONFIRMED");
        assertThat(action(ownerToken(), early.toString(), "complete", true))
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

    private Cookie ownerToken() {
        return TestTokens.accessTokenCookie(jwtEncoder, OWNER_ID, "ROLE_CLIENT", "ROLE_OWNER");
    }

    private static OwnerAppointmentResponse appointment(AppointmentStatus status) {
        return new OwnerAppointmentResponse(
                UUID.randomUUID(), status,
                Instant.parse("2026-12-01T09:00:00Z"), Instant.parse("2026-12-01T09:45:00Z"),
                EMPLOYEE_ID, "Anna", "Men's haircut", 8000, "PLN",
                new OwnerAppointmentClientResponse("Ola", "Lis", "+48600300400"),
                null, null);
    }
}
