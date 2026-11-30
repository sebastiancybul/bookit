package com.bookit.appointment;

import static org.assertj.core.api.Assertions.assertThat;

import com.bookit.TestcontainersConfiguration;
import com.bookit.appointment.entity.Appointment;
import com.bookit.appointment.entity.AppointmentStatus;
import com.bookit.appointment.repository.AppointmentRepository;
import com.bookit.auth.config.SecurityConfig;
import com.bookit.offering.service.OfferingService;
import com.bookit.offering.service.OfferingService.BookableOffering;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

@SpringBootTest
@AutoConfigureMockMvc
@Import({TestcontainersConfiguration.class, AvailabilityFlowIntegrationTest.FixedClockConfig.class})
class EmployeeAppointmentsFlowIntegrationTest {

    private static final String EMPLOYEE_APPOINTMENTS_URL = "/api/v1/employee/appointments";
    private static final String EMPLOYEES_URL = "/api/v1/owner/business/employees";
    private static final String OFFERINGS_URL = "/api/v1/owner/business/offerings";
    private static final String PASSWORD = "Testowe123!";
    private static final String FRIDAY_NINE_AM = "2026-11-27T08:00:00Z";

    @Autowired
    MockMvcTester mvc;

    @Autowired
    AppointmentRepository appointmentRepository;

    @Autowired
    OfferingService offeringService;

    private Cookie xsrf;

    @BeforeEach
    void fetchXsrfCookie() {
        xsrf = mvc.get().uri("/api/v1/csrf").exchange().getResponse().getCookie("XSRF-TOKEN");
    }

    @Test
    void employeeSeesOnlyOwnAppointmentsOfThatLocalDay() throws Exception {
        Business setup = business();
        Staff anna = linkedEmployee(setup, "Anna K.");
        Staff bartek = linkedEmployee(setup, "Bartek W.");
        UUID client = registerClient().id();
        insert(client, setup, anna.employeeId(), "2026-11-26T22:00:00Z");
        UUID midnight = insert(client, setup, anna.employeeId(), "2026-11-26T23:00:00Z");
        UUID morning = insert(client, setup, anna.employeeId(), FRIDAY_NINE_AM);
        insert(registerClient().id(), setup, bartek.employeeId(), FRIDAY_NINE_AM);
        insert(client, setup, anna.employeeId(), "2026-11-27T23:00:00Z");

        assertThat(day(anna.token(), "2026-11-27"))
                .hasStatus(HttpStatus.OK)
                .bodyJson()
                .satisfies(json -> {
                    assertThat(json).extractingPath("$.date").isEqualTo("2026-11-27");
                    assertThat(json).extractingPath("$.timezone").isEqualTo("Europe/Warsaw");
                    assertThat(json).extractingPath("$.appointments[*].id").asArray()
                            .containsExactly(midnight.toString(), morning.toString());
                    assertThat(json).extractingPath("$.appointments[0].employeeName").isEqualTo("Anna K.");
                    assertThat(json).extractingPath("$.appointments[0].client.phone").isEqualTo("+48600123456");
                    assertThat(json).doesNotHavePath("$.appointments[0].client.email");
                });
    }

    @Test
    void actionsFollowTheClockAndTheStatus() throws Exception {
        Business setup = business();
        Staff anna = linkedEmployee(setup, "Anna K.");
        UUID started = insert(registerClient().id(), setup, anna.employeeId(), "2026-11-26T09:00:00Z");
        UUID earlier = insert(registerClient().id(), setup, anna.employeeId(), "2026-11-26T08:00:00Z");
        UUID future = insert(registerClient().id(), setup, anna.employeeId(), FRIDAY_NINE_AM);

        assertThat(action(anna, future, "complete")).hasStatus(HttpStatus.UNPROCESSABLE_CONTENT)
                .bodyJson().extractingPath("$.code").isEqualTo("APPOINTMENT_NOT_STARTED");
        assertThat(action(anna, started, "complete")).hasStatus(HttpStatus.OK)
                .bodyJson().extractingPath("$.status").isEqualTo("COMPLETED");
        assertThat(action(anna, earlier, "no-show")).hasStatus(HttpStatus.OK)
                .bodyJson().extractingPath("$.status").isEqualTo("NO_SHOW");
        assertThat(action(anna, started, "no-show")).hasStatus(HttpStatus.CONFLICT)
                .bodyJson().extractingPath("$.code").isEqualTo("APPOINTMENT_NOT_CONFIRMED");

        assertThat(statusOf(started)).isEqualTo(AppointmentStatus.COMPLETED);
        assertThat(statusOf(earlier)).isEqualTo(AppointmentStatus.NO_SHOW);
        assertThat(statusOf(future)).isEqualTo(AppointmentStatus.CONFIRMED);
    }

    @Test
    void appointmentOfAnotherEmployeeIsNotFoundAndStaysUnchanged() throws Exception {
        Business setup = business();
        Staff anna = linkedEmployee(setup, "Anna K.");
        Staff bartek = linkedEmployee(setup, "Bartek W.");
        UUID bartekVisit = insert(registerClient().id(), setup, bartek.employeeId(), "2026-11-26T09:00:00Z");

        assertThat(action(anna, bartekVisit, "complete")).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(action(anna, UUID.randomUUID(), "complete")).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(statusOf(bartekVisit)).isEqualTo(AppointmentStatus.CONFIRMED);
    }

    @Test
    void unlinkedEmployeeWithStaleTokenGetsNotFound() throws Exception {
        Business setup = business();
        Staff anna = linkedEmployee(setup, "Anna K.");
        UUID visit = insert(registerClient().id(), setup, anna.employeeId(), "2026-11-26T09:00:00Z");

        assertThat(send(HttpMethod.DELETE, EMPLOYEES_URL + "/" + anna.employeeId() + "/account", setup.owner(), null))
                .hasStatus(HttpStatus.NO_CONTENT);

        assertThat(day(anna.token(), "2026-11-26")).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(action(anna, visit, "complete")).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(statusOf(visit)).isEqualTo(AppointmentStatus.CONFIRMED);
    }

    private record Business(Cookie owner, String offeringId) {
    }

    private record Client(Cookie token, UUID id, String email) {
    }

    private record Staff(Cookie token, String employeeId) {
    }

    private UUID insert(UUID clientId, Business setup, String employeeId, String start) {
        BookableOffering offering = offeringService.getBookable(UUID.fromString(setup.offeringId()));
        return appointmentRepository.saveAndFlush(Appointment.book(clientId, UUID.fromString(employeeId),
                offering, Instant.parse(start), null, UUID.randomUUID())).getId();
    }

    private AppointmentStatus statusOf(UUID id) {
        return appointmentRepository.findById(id).orElseThrow().getStatus();
    }

    private MvcTestResult day(Cookie token, String date) {
        return mvc.get().uri(EMPLOYEE_APPOINTMENTS_URL + "?date=" + date).cookie(token).exchange();
    }

    private MvcTestResult action(Staff staff, UUID id, String name) {
        return send(HttpMethod.POST, EMPLOYEE_APPOINTMENTS_URL + "/" + id + "/" + name, staff.token(), null);
    }

    private Client registerClient() throws Exception {
        String email = "employee-appointments-" + UUID.randomUUID() + "@test.pl";
        String registerJson = """
                {"email": "%s", "password": "%s", "firstName": "Ola",
                 "lastName": "Kowalska", "phone": "+48600123456"}
                """.formatted(email, PASSWORD);
        MvcTestResult registered = send(HttpMethod.POST, "/api/v1/auth/register", null, registerJson);
        assertThat(registered).hasStatus(HttpStatus.CREATED);
        String id = JsonPath.read(registered.getResponse().getContentAsString(), "$.id");
        return new Client(
                registered.getResponse().getCookie(SecurityConfig.ACCESS_TOKEN_COOKIE), UUID.fromString(id), email);
    }

    private Business business() throws Exception {
        Cookie clientToken = registerClient().token();
        String businessJson = """
                {"name": "Shop", "categoryCode": "BARBER", "phone": "123456789",
                 "street": "Floriańska 1", "city": "Kraków", "postalCode": "31-019"}
                """;
        MvcTestResult business = send(HttpMethod.POST, "/api/v1/owner/business", clientToken, businessJson);
        assertThat(business).hasStatus(HttpStatus.CREATED);
        Cookie owner = business.getResponse().getCookie(SecurityConfig.ACCESS_TOKEN_COOKIE);

        String offeringJson = """
                {"name": "Haircut", "priceAmount": 5000, "durationMinutes": 30, "bufferMinutes": 15}
                """;
        MvcTestResult offering = send(HttpMethod.POST, OFFERINGS_URL, owner, offeringJson);
        assertThat(offering).hasStatus(HttpStatus.CREATED);
        return new Business(owner, JsonPath.read(offering.getResponse().getContentAsString(), "$.id"));
    }

    private Staff linkedEmployee(Business setup, String displayName) throws Exception {
        MvcTestResult created = send(HttpMethod.POST, EMPLOYEES_URL, setup.owner(),
                "{\"displayName\": \"%s\"}".formatted(displayName));
        assertThat(created).hasStatus(HttpStatus.CREATED);
        String employeeId = JsonPath.read(created.getResponse().getContentAsString(), "$.id");

        Client person = registerClient();
        assertThat(send(HttpMethod.PUT, EMPLOYEES_URL + "/" + employeeId + "/account", setup.owner(),
                        "{\"email\": \"%s\"}".formatted(person.email())))
                .hasStatus(HttpStatus.OK);

        MvcTestResult login = send(HttpMethod.POST, "/api/v1/auth/login", null,
                "{\"email\": \"%s\", \"password\": \"%s\"}".formatted(person.email(), PASSWORD));
        assertThat(login).hasStatus(HttpStatus.OK);
        return new Staff(login.getResponse().getCookie(SecurityConfig.ACCESS_TOKEN_COOKIE), employeeId);
    }

    private MvcTestResult send(HttpMethod method, String uri, Cookie token, String json) {
        var request = mvc.method(method).uri(uri)
                .cookie(xsrf)
                .header("X-XSRF-TOKEN", xsrf.getValue());
        if (token != null) {
            request = request.cookie(token);
        }
        if (json != null) {
            request = request.contentType(MediaType.APPLICATION_JSON).content(json);
        }
        return request.exchange();
    }
}
