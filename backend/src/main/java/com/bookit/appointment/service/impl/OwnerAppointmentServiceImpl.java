package com.bookit.appointment.service.impl;

import com.bookit.appointment.dto.OwnerAppointmentResponse;
import com.bookit.appointment.dto.OwnerDayAppointmentsResponse;
import com.bookit.appointment.entity.Appointment;
import com.bookit.appointment.repository.AppointmentRepository;
import com.bookit.appointment.service.OwnerAppointmentService;
import com.bookit.business.service.BusinessService;
import com.bookit.employee.service.EmployeeService;
import com.bookit.shared.error.InvalidFieldException;
import com.bookit.shared.error.ResourceNotFoundException;
import com.bookit.user.service.UserService;
import com.bookit.user.service.UserService.ClientContact;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.BiConsumer;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class OwnerAppointmentServiceImpl implements OwnerAppointmentService {

    static final int MAX_YEARS_AWAY = 5;

    private final AppointmentRepository appointmentRepository;
    private final BusinessService businessService;
    private final EmployeeService employeeService;
    private final UserService userService;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public OwnerDayAppointmentsResponse listDay(UUID ownerId, LocalDate date, UUID employeeId) {
        UUID businessId = businessService.getMyBusinessId(ownerId);
        ZoneId zone = businessService.getBookingSettings(businessId).zone();
        LocalDate today = LocalDate.now(clock.withZone(zone));
        if (date.isBefore(today.minusYears(MAX_YEARS_AWAY)) || date.isAfter(today.plusYears(MAX_YEARS_AWAY))) {
            throw new InvalidFieldException("date", "Date must be within " + MAX_YEARS_AWAY + " years from today");
        }
        Instant from = date.atStartOfDay(zone).toInstant();
        Instant to = date.plusDays(1).atStartOfDay(zone).toInstant();
        List<Appointment> appointments = employeeId == null
                ? appointmentRepository.findForBusinessDay(businessId, from, to)
                : appointmentRepository.findForBusinessEmployeeDay(businessId, employeeId, from, to);
        Map<UUID, String> employeeNames =
                employeeService.getDisplayNames(idsOf(appointments, Appointment::getEmployeeId));
        Map<UUID, ClientContact> clients =
                userService.getClientContacts(idsOf(appointments, Appointment::getClientId));
        List<OwnerAppointmentResponse> responses = appointments.stream()
                .map(appointment -> OwnerAppointmentResponse.from(
                        appointment,
                        required(employeeNames, appointment.getEmployeeId()),
                        required(clients, appointment.getClientId())))
                .toList();
        return new OwnerDayAppointmentsResponse(date, zone.getId(), responses);
    }

    @Override
    @Transactional
    public OwnerAppointmentResponse cancel(UUID ownerId, UUID appointmentId) {
        return change(ownerId, appointmentId, Appointment::cancelByBusiness);
    }

    @Override
    @Transactional
    public OwnerAppointmentResponse complete(UUID ownerId, UUID appointmentId) {
        return change(ownerId, appointmentId, Appointment::complete);
    }

    @Override
    @Transactional
    public OwnerAppointmentResponse markNoShow(UUID ownerId, UUID appointmentId) {
        return change(ownerId, appointmentId, Appointment::markNoShow);
    }

    private OwnerAppointmentResponse change(
            UUID ownerId, UUID appointmentId, BiConsumer<Appointment, Instant> action) {
        UUID businessId = businessService.getMyBusinessId(ownerId);
        Appointment appointment = appointmentRepository.findByIdAndBusinessId(appointmentId, businessId)
                .orElseThrow(() -> new ResourceNotFoundException("Appointment", appointmentId));
        action.accept(appointment, clock.instant());
        appointmentRepository.flush();
        UUID employeeId = appointment.getEmployeeId();
        UUID clientId = appointment.getClientId();
        return OwnerAppointmentResponse.from(
                appointment,
                required(employeeService.getDisplayNames(List.of(employeeId)), employeeId),
                required(userService.getClientContacts(List.of(clientId)), clientId));
    }

    private static Set<UUID> idsOf(List<Appointment> appointments, Function<Appointment, UUID> id) {
        return appointments.stream().map(id).collect(Collectors.toSet());
    }

    private static <V> V required(Map<UUID, V> values, UUID id) {
        V value = values.get(id);
        if (value == null) {
            throw new IllegalStateException("Missing data for id " + id);
        }
        return value;
    }
}
