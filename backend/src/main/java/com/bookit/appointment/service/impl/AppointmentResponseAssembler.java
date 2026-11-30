package com.bookit.appointment.service.impl;

import com.bookit.appointment.dto.OwnerAppointmentResponse;
import com.bookit.appointment.entity.Appointment;
import com.bookit.employee.service.EmployeeService;
import com.bookit.user.service.UserService;
import com.bookit.user.service.UserService.ClientContact;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
class AppointmentResponseAssembler {

    private final EmployeeService employeeService;
    private final UserService userService;

    List<OwnerAppointmentResponse> toResponses(List<Appointment> appointments) {
        Map<UUID, String> employeeNames =
                employeeService.getDisplayNames(idsOf(appointments, Appointment::getEmployeeId));
        Map<UUID, ClientContact> clients =
                userService.getClientContacts(idsOf(appointments, Appointment::getClientId));
        return appointments.stream()
                .map(appointment -> OwnerAppointmentResponse.from(
                        appointment,
                        required(employeeNames, appointment.getEmployeeId()),
                        required(clients, appointment.getClientId())))
                .toList();
    }

    OwnerAppointmentResponse toResponse(Appointment appointment) {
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
