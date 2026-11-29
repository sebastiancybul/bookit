package com.bookit.appointment;

import static org.assertj.core.api.Assertions.assertThat;

import com.bookit.TestcontainersConfiguration;
import com.bookit.appointment.entity.Appointment;
import com.bookit.appointment.entity.AppointmentStatus;
import com.bookit.appointment.entity.CancelledBy;
import com.bookit.appointment.repository.AppointmentRepository;
import com.bookit.auth.config.SecurityConfig;
import com.bookit.offering.service.OfferingService;
import com.bookit.offering.service.OfferingService.BookableOffering;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

@SpringBootTest
@AutoConfigureMockMvc
@Import({TestcontainersConfiguration.class, AvailabilityFlowIntegrationTest.FixedClockConfig.class})
class OwnerAppointmentsFlowIntegrationTest {

    private static final String OWNER_APPOINTMENTS_URL = "/api/v1/owner/business/appointments";
    private static final String EMPLOYEES_URL = "/api/v1/owner/business/employees";
    private static final String OFFERINGS_URL = "/api/v1/owner/business/offerings";
    private static final String NOW = "2026-11-26T09:20:00Z";
    private static final String FRIDAY_NINE_AM = "2026-11-27T08:00:00Z";

    private static final String WEEK_JSON = """
            {"intervals": [
              {"dayOfWeek": 4, "startTime": "09:00", "endTime": "13:00"},
              {"dayOfWeek": 5, "startTime": "09:00", "endTime": "11:00"}
            ]}
            """;

    @Autowired
    MockMvcTester mvc;

    @Autowired
    AppointmentRepository appointmentRepository;

    @Autowired
    OfferingService offeringService;

    @Autowired
    JdbcTemplate jdbcTemplate;

    private Cookie xsrf;

    @BeforeEach
    void fetchXsrfCookie() {
        xsrf = mvc.get().uri("/api/v1/csrf").exchange().getResponse().getCookie("XSRF-TOKEN");
    }

    @Test
    void dayListHasOnlyMyAppointmentsStartingOnThatLocalDayInOrder() throws Exception {
        Business mine = business();
        Business other = business();
        String bartek = bookableEmployee(mine, "Bartek W.");
        Client client = registerClient();
        insert(client, mine, mine.employeeId(), "2026-11-26T22:00:00Z");
        UUID midnight = insert(client, mine, mine.employeeId(), "2026-11-26T23:00:00Z");
        UUID morning = insert(registerClient(), mine, bartek, "2026-11-27T08:00:00Z");
        UUID cancelled = insert(client, mine, mine.employeeId(), "2026-11-27T10:00:00Z");
        cancelByClientInDatabase(cancelled);
        UUID lastMinute = insert(client, mine, mine.employeeId(), "2026-11-27T22:59:00Z");
        insert(registerClient(), mine, bartek, "2026-11-27T23:00:00Z");
        insert(registerClient(), other, other.employeeId(), "2026-11-27T08:00:00Z");

        assertThat(day(mine, "2026-11-27", null))
                .hasStatus(HttpStatus.OK)
                .bodyJson()
                .satisfies(json -> {
                    assertThat(json).extractingPath("$.date").isEqualTo("2026-11-27");
                    assertThat(json).extractingPath("$.timezone").isEqualTo("Europe/Warsaw");
                    assertThat(json).extractingPath("$.appointments[*].id").asArray().containsExactly(
                            midnight.toString(), morning.toString(), cancelled.toString(), lastMinute.toString());
                    assertThat(json).extractingPath("$.appointments[1].employeeName").isEqualTo("Bartek W.");
                    assertThat(json).extractingPath("$.appointments[1].client.firstName").isEqualTo("Ola");
                    assertThat(json).extractingPath("$.appointments[1].client.phone").isEqualTo("+48600123456");
                    assertThat(json).doesNotHavePath("$.appointments[1].client.email");
                    assertThat(json).extractingPath("$.appointments[2].status").isEqualTo("CANCELLED");
                    assertThat(json).extractingPath("$.appointments[2].cancelledBy").isEqualTo("CLIENT");
                });
        assertThat(day(mine, "2026-11-27", bartek))
                .bodyJson()
                .extractingPath("$.appointments[*].id").asArray()
                .containsExactly(morning.toString());
    }

    @Test
    void actionsFollowTheClockAndTheStatus() throws Exception {
        Business setup = business();
        UUID started = insert(registerClient(), setup, setup.employeeId(), "2026-11-26T09:00:00Z");
        UUID earlier = insert(registerClient(), setup, setup.employeeId(), "2026-11-26T08:00:00Z");
        UUID future = insert(registerClient(), setup, setup.employeeId(), FRIDAY_NINE_AM);

        assertThat(action(setup, started, "cancel")).hasStatus(HttpStatus.UNPROCESSABLE_CONTENT)
                .bodyJson().extractingPath("$.code").isEqualTo("APPOINTMENT_ALREADY_STARTED");
        assertThat(action(setup, future, "complete")).hasStatus(HttpStatus.UNPROCESSABLE_CONTENT)
                .bodyJson().extractingPath("$.code").isEqualTo("APPOINTMENT_NOT_STARTED");

        assertThat(action(setup, started, "complete")).hasStatus(HttpStatus.OK)
                .bodyJson().extractingPath("$.status").isEqualTo("COMPLETED");
        assertThat(action(setup, earlier, "no-show")).hasStatus(HttpStatus.OK)
                .bodyJson().extractingPath("$.status").isEqualTo("NO_SHOW");
        assertThat(action(setup, started, "no-show")).hasStatus(HttpStatus.CONFLICT)
                .bodyJson().extractingPath("$.code").isEqualTo("APPOINTMENT_NOT_CONFIRMED");

        assertThat(statusOf(started)).isEqualTo(AppointmentStatus.COMPLETED);
        assertThat(statusOf(earlier)).isEqualTo(AppointmentStatus.NO_SHOW);
    }

    @Test
    void ownerCancelIgnoresTheClientDeadlineAndFreesTheSlot() throws Exception {
        Business setup = business();
        UUID future = insert(registerClient(), setup, setup.employeeId(), FRIDAY_NINE_AM);
        assertThat(availableTimes(setup)).doesNotContain("09:00");

        assertThat(action(setup, future, "cancel"))
                .hasStatus(HttpStatus.OK)
                .bodyJson()
                .satisfies(json -> {
                    assertThat(json).extractingPath("$.status").isEqualTo("CANCELLED");
                    assertThat(json).extractingPath("$.cancelledBy").isEqualTo("BUSINESS");
                });

        Appointment cancelled = appointmentRepository.findById(future).orElseThrow();
        assertThat(cancelled.getCancelledAt()).isEqualTo(Instant.parse(NOW));
        assertThat(availableTimes(setup)).contains("09:00");
    }

    @Test
    void anotherOwnersAppointmentIsNotFoundAndStaysUnchanged() throws Exception {
        Business mine = business();
        Business other = business();
        UUID theirs = insert(registerClient(), other, other.employeeId(), FRIDAY_NINE_AM);

        assertThat(action(mine, theirs, "cancel")).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(action(mine, UUID.randomUUID(), "cancel")).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(statusOf(theirs)).isEqualTo(AppointmentStatus.CONFIRMED);
    }

    @Test
    void concurrentClientAndOwnerCancelSucceedOnceAndTheWinnerIsRecorded() throws Exception {
        for (int round = 0; round < 10; round++) {
            Business setup = business();
            setFreeCancellationHours(setup, 0);
            Client client = registerClient();
            UUID id = insert(client, setup, setup.employeeId(), FRIDAY_NINE_AM);

            List<Integer> statuses = inParallel(
                    () -> send(HttpMethod.POST, "/api/v1/appointments/" + id + "/cancel", client.token(), null),
                    () -> action(setup, id, "cancel"));

            assertThat(statuses).as("round %d", round).containsExactlyInAnyOrder(200, 409);
            Appointment appointment = appointmentRepository.findById(id).orElseThrow();
            assertThat(appointment.getStatus()).isEqualTo(AppointmentStatus.CANCELLED);
            CancelledBy winner = statuses.getFirst() == 200 ? CancelledBy.CLIENT : CancelledBy.BUSINESS;
            assertThat(appointment.getCancelledBy()).as("round %d", round).isEqualTo(winner);
        }
    }

    private record Business(Cookie owner, String slug, String offeringId, String employeeId) {
    }

    private record Client(Cookie token, UUID id) {
    }

    private UUID insert(Client client, Business setup, String employeeId, String start) {
        BookableOffering offering = offeringService.getBookable(UUID.fromString(setup.offeringId()));
        return appointmentRepository.saveAndFlush(Appointment.book(client.id(), UUID.fromString(employeeId),
                offering, Instant.parse(start), null, UUID.randomUUID())).getId();
    }

    private void cancelByClientInDatabase(UUID id) {
        jdbcTemplate.update("""
                UPDATE appointments
                SET status = 'CANCELLED', cancelled_at = now(), cancelled_by = 'CLIENT'
                WHERE id = ?
                """, id);
    }

    private void setFreeCancellationHours(Business setup, int hours) {
        jdbcTemplate.update("UPDATE businesses SET free_cancellation_hours = ? WHERE slug = ?", hours, setup.slug());
    }

    private AppointmentStatus statusOf(UUID id) {
        return appointmentRepository.findById(id).orElseThrow().getStatus();
    }

    private MvcTestResult day(Business setup, String date, String employeeId) {
        String query = employeeId == null ? "?date=" + date : "?date=" + date + "&employeeId=" + employeeId;
        return mvc.get().uri(OWNER_APPOINTMENTS_URL + query).cookie(setup.owner()).exchange();
    }

    private MvcTestResult action(Business setup, UUID id, String name) {
        return send(HttpMethod.POST, OWNER_APPOINTMENTS_URL + "/" + id + "/" + name, setup.owner(), null);
    }

    private List<String> availableTimes(Business setup) throws Exception {
        String url = "/api/v1/businesses/%s/availability?offeringId=%s&employeeId=%s&date=2026-11-27"
                .formatted(setup.slug(), setup.offeringId(), setup.employeeId());
        return JsonPath.read(mvc.get().uri(url).exchange().getResponse().getContentAsString(), "$[*].localTime");
    }

    @SafeVarargs
    private List<Integer> inParallel(Callable<MvcTestResult>... requests) throws Exception {
        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService executor = Executors.newFixedThreadPool(requests.length)) {
            List<Future<Integer>> futures = new ArrayList<>();
            for (var request : requests) {
                futures.add(executor.submit(() -> {
                    start.await();
                    return request.call().getResponse().getStatus();
                }));
            }
            start.countDown();
            List<Integer> statuses = new ArrayList<>();
            for (Future<Integer> future : futures) {
                statuses.add(future.get());
            }
            return statuses;
        }
    }

    private Client registerClient() throws Exception {
        String registerJson = """
                {"email": "%s", "password": "Testowe123!", "firstName": "Ola",
                 "lastName": "Kowalska", "phone": "+48600123456"}
                """.formatted("owner-appointments-" + UUID.randomUUID() + "@test.pl");
        MvcTestResult registered = send(HttpMethod.POST, "/api/v1/auth/register", null, registerJson);
        assertThat(registered).hasStatus(HttpStatus.CREATED);
        String id = JsonPath.read(registered.getResponse().getContentAsString(), "$.id");
        return new Client(registered.getResponse().getCookie(SecurityConfig.ACCESS_TOKEN_COOKIE), UUID.fromString(id));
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
        String slug = JsonPath.read(business.getResponse().getContentAsString(), "$.slug");

        String offeringJson = """
                {"name": "Haircut", "priceAmount": 5000, "durationMinutes": 30, "bufferMinutes": 15}
                """;
        MvcTestResult offering = send(HttpMethod.POST, OFFERINGS_URL, owner, offeringJson);
        assertThat(offering).hasStatus(HttpStatus.CREATED);
        String offeringId = JsonPath.read(offering.getResponse().getContentAsString(), "$.id");

        Business withoutEmployee = new Business(owner, slug, offeringId, null);
        return new Business(owner, slug, offeringId, bookableEmployee(withoutEmployee, "Anna K."));
    }

    private String bookableEmployee(Business setup, String displayName) throws Exception {
        MvcTestResult created = send(HttpMethod.POST, EMPLOYEES_URL, setup.owner(),
                "{\"displayName\": \"%s\"}".formatted(displayName));
        assertThat(created).hasStatus(HttpStatus.CREATED);
        String employeeId = JsonPath.read(created.getResponse().getContentAsString(), "$.id");
        assertThat(send(HttpMethod.PUT, EMPLOYEES_URL + "/" + employeeId + "/offerings", setup.owner(),
                        "{\"offeringIds\": [\"%s\"]}".formatted(setup.offeringId())))
                .hasStatus(HttpStatus.OK);
        assertThat(send(HttpMethod.PUT, EMPLOYEES_URL + "/" + employeeId + "/schedule", setup.owner(), WEEK_JSON))
                .hasStatus(HttpStatus.OK);
        return employeeId;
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
