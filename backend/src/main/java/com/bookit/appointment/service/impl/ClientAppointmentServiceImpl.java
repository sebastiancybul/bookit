package com.bookit.appointment.service.impl;

import com.bookit.appointment.dto.ClientAppointmentResponse;
import com.bookit.appointment.dto.ClientAppointmentScope;
import com.bookit.appointment.entity.Appointment;
import com.bookit.appointment.repository.AppointmentRepository;
import com.bookit.appointment.service.ClientAppointmentService;
import com.bookit.business.service.BusinessService;
import com.bookit.business.service.BusinessService.AppointmentBusiness;
import com.bookit.employee.service.EmployeeService;
import com.bookit.shared.error.ResourceNotFoundException;
import com.bookit.shared.web.PageResponse;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ClientAppointmentServiceImpl implements ClientAppointmentService {

    static final int PAGE_SIZE = 10;

    private final AppointmentRepository appointmentRepository;
    private final BusinessService businessService;
    private final EmployeeService employeeService;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public PageResponse<ClientAppointmentResponse> list(UUID clientId, ClientAppointmentScope scope, int page) {
        Instant now = clock.instant();
        PageRequest pageRequest = PageRequest.of(page, PAGE_SIZE);
        Page<Appointment> appointments = switch (scope) {
            case UPCOMING -> appointmentRepository.findUpcomingForClient(clientId, now, pageRequest);
            case PAST -> appointmentRepository.findPastForClient(clientId, now, pageRequest);
        };
        Map<UUID, AppointmentBusiness> businesses =
                businessService.getAppointmentBusinesses(idsOf(appointments, Appointment::getBusinessId));
        Map<UUID, String> employeeNames =
                employeeService.getDisplayNames(idsOf(appointments, Appointment::getEmployeeId));
        return PageResponse.from(appointments, appointment -> ClientAppointmentResponse.from(
                appointment,
                required(businesses, appointment.getBusinessId()),
                required(employeeNames, appointment.getEmployeeId()),
                now));
    }

    @Override
    @Transactional
    public ClientAppointmentResponse cancel(UUID clientId, UUID appointmentId) {
        Appointment appointment = appointmentRepository.findByIdAndClientId(appointmentId, clientId)
                .orElseThrow(() -> new ResourceNotFoundException("Appointment", appointmentId));
        UUID businessId = appointment.getBusinessId();
        AppointmentBusiness business =
                required(businessService.getAppointmentBusinesses(List.of(businessId)), businessId);
        Instant now = clock.instant();
        appointment.cancelByClient(now, business.freeCancellationHours());
        appointmentRepository.flush();
        UUID employeeId = appointment.getEmployeeId();
        String employeeName = required(employeeService.getDisplayNames(List.of(employeeId)), employeeId);
        return ClientAppointmentResponse.from(appointment, business, employeeName, now);
    }

    private static Set<UUID> idsOf(Page<Appointment> appointments, Function<Appointment, UUID> id) {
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
