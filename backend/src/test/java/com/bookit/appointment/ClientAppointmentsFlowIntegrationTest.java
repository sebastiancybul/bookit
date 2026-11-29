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
import jakarta.persistence.EntityManagerFactory;
import jakarta.servlet.http.Cookie;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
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

@SpringBootTest(properties = "spring.jpa.properties.hibernate.generate_statistics=true")
@AutoConfigureMockMvc
@Import({TestcontainersConfiguration.class, AvailabilityFlowIntegrationTest.FixedClockConfig.class})
class ClientAppointmentsFlowIntegrationTest {

    private static final String MY_APPOINTMENTS_URL = "/api/v1/me/appointments";
    private static final String APPOINTMENTS_URL = "/api/v1/appointments";
    private static final String EMPLOYEES_URL = "/api/v1/owner/business/employees";
    private static final String OFFERINGS_URL = "/api/v1/owner/business/offerings";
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

    @Autowired
    EntityManagerFactory entityManagerFactory;

    private Cookie xsrf;

    @BeforeEach
    void fetchXsrfCookie() {
        xsrf = mvc.get().uri("/api/v1/csrf").exchange().getResponse().getCookie("XSRF-TOKEN");
    }

    @Test
    void upcomingAndPastSplitEveryAppointmentExactlyOnceInTheRightOrder() throws Exception {
        Business setup = business();
        Client client = registerClient();
        UUID ongoing = insert(client, setup, "2026-11-26T09:00:00Z");
        UUID friday = insert(client, setup, "2026-11-27T08:00:00Z");
        UUID saturday = insert(client, setup, "2026-11-28T10:00:00Z");
        UUID ended = insert(client, setup, "2026-11-25T10:00:00Z");
        UUID cancelledFuture = insert(client, setup, "2026-11-29T10:00:00Z");
        cancelByBusiness(cancelledFuture);
        insert(registerClient(), setup, "2026-11-30T10:00:00Z");

        assertThat(list(client, "UPCOMING", 0))
                .hasStatus(HttpStatus.OK)
                .bodyJson()
                .satisfies(json -> {
                    assertThat(json).extractingPath("$.content[*].id").asArray()
                            .containsExactly(ongoing.toString(), friday.toString(), saturday.toString());
                    assertThat(json).extractingPath("$.content[*].cancellable").asArray()
                            .containsExactly(false, false, true);
                    assertThat(json).extractingPath("$.content[2].freeCancellationUntil")
                            .isEqualTo("2026-11-27T10:00:00Z");
                    assertThat(json).extractingPath("$.content[2].employeeName").isEqualTo("Anna K.");
                    assertThat(json).extractingPath("$.content[2].offeringName").isEqualTo("Haircut");
                    assertThat(json).extractingPath("$.content[2].business.name").isEqualTo("Shop");
                    assertThat(json).extractingPath("$.content[2].business.slug").isEqualTo(setup.slug());
                    assertThat(json).extractingPath("$.content[2].business.timezone").isEqualTo("Europe/Warsaw");
                });
        assertThat(list(client, "PAST", 0))
                .hasStatus(HttpStatus.OK)
                .bodyJson()
                .satisfies(json -> {
                    assertThat(json).extractingPath("$.content[*].id").asArray()
                            .containsExactly(cancelledFuture.toString(), ended.toString());
                    assertThat(json).extractingPath("$.content[0].status").isEqualTo("CANCELLED");
                    assertThat(json).extractingPath("$.content[0].cancelledBy").isEqualTo("BUSINESS");
                    assertThat(json).extractingPath("$.content[1].status").isEqualTo("CONFIRMED");
                });
    }

    @Test
    void listIsPagedByTen() throws Exception {
        Business setup = business();
        Client client = registerClient();
        for (int day = 0; day < 11; day++) {
            insert(client, setup, Instant.parse("2026-11-28T10:00:00Z").plus(Duration.ofDays(day)).toString());
        }

        assertThat(list(client, "UPCOMING", 0))
                .bodyJson()
                .satisfies(json -> {
                    assertThat(json).extractingPath("$.content").asArray().hasSize(10);
                    assertThat(json).extractingPath("$.totalElements").isEqualTo(11);
                    assertThat(json).extractingPath("$.totalPages").isEqualTo(2);
                });
        assertThat(list(client, "UPCOMING", 1))
                .bodyJson()
                .satisfies(json -> {
                    assertThat(json).extractingPath("$.content[*].startTime").asArray()
                            .containsExactly("2026-12-08T10:00:00Z");
                    assertThat(json).extractingPath("$.page").isEqualTo(1);
                });
    }

    @Test
    void listRunsTheSameNumberOfQueriesForOneAndManyAppointments() throws Exception {
        Business setup = business();
        String bartek = bookableEmployee(setup, "Bartek W.");
        Client few = registerClient();
        insert(few, setup, setup.employeeId(), "2026-11-28T10:00:00Z");
        Client many = registerClient();
        for (int day = 0; day < 6; day++) {
            String employee = day % 2 == 0 ? setup.employeeId() : bartek;
            insert(many, setup, employee, Instant.parse("2026-11-28T11:00:00Z").plus(Duration.ofDays(day)).toString());
        }

        long forOne = statementsFor(few);
        long forMany = statementsFor(many);

        assertThat(forMany).isEqualTo(forOne);
    }

    @Test
    void cancellingBeforeTheDeadlineFreesTheSlot() throws Exception {
        Business setup = business();
        setFreeCancellationHours(setup, 0);
        Client client = registerClient();
        String id = book(client, setup, FRIDAY_NINE_AM);
        assertThat(availableTimes(setup)).doesNotContain("09:00");

        assertThat(cancel(client, id))
                .hasStatus(HttpStatus.OK)
                .bodyJson()
                .satisfies(json -> {
                    assertThat(json).extractingPath("$.status").isEqualTo("CANCELLED");
                    assertThat(json).extractingPath("$.cancelledBy").isEqualTo("CLIENT");
                    assertThat(json).extractingPath("$.cancellable").isEqualTo(false);
                });

        Appointment cancelled = appointmentRepository.findById(UUID.fromString(id)).orElseThrow();
        assertThat(cancelled.getCancelledAt()).isEqualTo(Instant.parse("2026-11-26T09:20:00Z"));
        assertThat(availableTimes(setup)).contains("09:00");
        assertThat(list(client, "PAST", 0)).bodyJson().extractingPath("$.content[0].id").isEqualTo(id);
    }

    @Test
    void cancellingAfterTheDeadlineReturns422AndKeepsTheAppointment() throws Exception {
        Business setup = business();
        Client client = registerClient();
        String id = book(client, setup, FRIDAY_NINE_AM);

        assertThat(cancel(client, id))
                .hasStatus(HttpStatus.UNPROCESSABLE_CONTENT)
                .bodyJson()
                .extractingPath("$.code")
                .isEqualTo("CANCELLATION_DEADLINE_PASSED");
        assertThat(statusOf(id)).isEqualTo(AppointmentStatus.CONFIRMED);
    }

    @Test
    void cancellingTwiceReturns409() throws Exception {
        Business setup = business();
        setFreeCancellationHours(setup, 0);
        Client client = registerClient();
        String id = book(client, setup, FRIDAY_NINE_AM);
        assertThat(cancel(client, id)).hasStatus(HttpStatus.OK);

        assertThat(cancel(client, id))
                .hasStatus(HttpStatus.CONFLICT)
                .bodyJson()
                .extractingPath("$.code")
                .isEqualTo("APPOINTMENT_NOT_CANCELLABLE");
    }

    @Test
    void anotherClientsAppointmentIsNotFoundAndStaysConfirmed() throws Exception {
        Business setup = business();
        setFreeCancellationHours(setup, 0);
        String id = book(registerClient(), setup, FRIDAY_NINE_AM);

        assertThat(cancel(registerClient(), id)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(cancel(registerClient(), UUID.randomUUID().toString())).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(statusOf(id)).isEqualTo(AppointmentStatus.CONFIRMED);
    }

    @Test
    void concurrentCancelsSucceedOnce() throws Exception {
        for (int round = 0; round < 5; round++) {
            Business setup = business();
            setFreeCancellationHours(setup, 0);
            Client client = registerClient();
            String id = book(client, setup, FRIDAY_NINE_AM);

            List<Integer> statuses = inParallel(() -> cancel(client, id), () -> cancel(client, id));

            assertThat(statuses).as("round %d", round).containsExactlyInAnyOrder(200, 409);
            assertThat(statusOf(id)).isEqualTo(AppointmentStatus.CANCELLED);
        }
    }

    private record Business(Cookie owner, String slug, String offeringId, String employeeId) {
    }

    private record Client(Cookie token, UUID id) {
    }

    private UUID insert(Client client, Business setup, String start) {
        return insert(client, setup, setup.employeeId(), start);
    }

    private UUID insert(Client client, Business setup, String employeeId, String start) {
        BookableOffering offering = offeringService.getBookable(UUID.fromString(setup.offeringId()));
        return appointmentRepository.saveAndFlush(Appointment.book(client.id(), UUID.fromString(employeeId),
                offering, Instant.parse(start), null, UUID.randomUUID())).getId();
    }

    private void cancelByBusiness(UUID id) {
        jdbcTemplate.update("""
                UPDATE appointments
                SET status = 'CANCELLED', cancelled_at = now(), cancelled_by = 'BUSINESS'
                WHERE id = ?
                """, id);
    }

    private void setFreeCancellationHours(Business setup, int hours) {
        jdbcTemplate.update("UPDATE businesses SET free_cancellation_hours = ? WHERE slug = ?", hours, setup.slug());
    }

    private AppointmentStatus statusOf(String id) {
        return appointmentRepository.findById(UUID.fromString(id)).orElseThrow().getStatus();
    }

    private long statementsFor(Client client) {
        Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.clear();
        assertThat(list(client, "UPCOMING", 0)).hasStatus(HttpStatus.OK);
        return statistics.getPrepareStatementCount();
    }

    private List<String> availableTimes(Business setup) throws Exception {
        String url = "/api/v1/businesses/%s/availability?offeringId=%s&employeeId=%s&date=2026-11-27"
                .formatted(setup.slug(), setup.offeringId(), setup.employeeId());
        return JsonPath.read(mvc.get().uri(url).exchange().getResponse().getContentAsString(), "$[*].localTime");
    }

    @SafeVarargs
    private List<Integer> inParallel(java.util.concurrent.Callable<MvcTestResult>... requests) throws Exception {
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

    private MvcTestResult list(Client client, String scope, int page) {
        return mvc.get().uri(MY_APPOINTMENTS_URL + "?scope=" + scope + "&page=" + page).cookie(client.token()).exchange();
    }

    private MvcTestResult cancel(Client client, String id) {
        return send(HttpMethod.POST, APPOINTMENTS_URL + "/" + id + "/cancel", client.token(), null);
    }

    private String book(Client client, Business setup, String start) throws Exception {
        String json = """
                {"offeringId": "%s", "employeeId": "%s", "startTime": "%s"}
                """.formatted(setup.offeringId(), setup.employeeId(), start);
        MvcTestResult booked = mvc.post().uri(APPOINTMENTS_URL)
                .cookie(xsrf, client.token())
                .header("X-XSRF-TOKEN", xsrf.getValue())
                .header("Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json)
                .exchange();
        assertThat(booked).hasStatus(HttpStatus.CREATED);
        return JsonPath.read(booked.getResponse().getContentAsString(), "$.id");
    }

    private Client registerClient() throws Exception {
        String registerJson = """
                {"email": "%s", "password": "Testowe123!", "firstName": "Ola",
                 "lastName": "Kowalska", "phone": "+48600123456"}
                """.formatted("my-appointments-" + UUID.randomUUID() + "@test.pl");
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
