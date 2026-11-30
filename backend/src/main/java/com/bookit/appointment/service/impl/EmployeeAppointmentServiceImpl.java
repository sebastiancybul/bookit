package com.bookit.appointment.service.impl;

import com.bookit.appointment.dto.OwnerAppointmentResponse;
import com.bookit.appointment.dto.OwnerDayAppointmentsResponse;
import com.bookit.appointment.entity.Appointment;
import com.bookit.appointment.repository.AppointmentRepository;
import com.bookit.appointment.service.EmployeeAppointmentService;
import com.bookit.business.service.BusinessService;
import com.bookit.employee.service.EmployeeService;
import com.bookit.employee.service.EmployeeService.Employment;
import com.bookit.shared.error.ResourceNotFoundException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.function.BiConsumer;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class EmployeeAppointmentServiceImpl implements EmployeeAppointmentService {

    private final AppointmentRepository appointmentRepository;
    private final EmployeeService employeeService;
    private final BusinessService businessService;
    private final AppointmentResponseAssembler assembler;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public OwnerDayAppointmentsResponse listDay(UUID userId, LocalDate date) {
        Employment employment = employeeService.getMyEmployment(userId);
        ZoneId zone = businessService.getBookingSettings(employment.businessId()).zone();
        DayWindow day = DayWindow.of(date, zone, clock);
        List<Appointment> appointments = appointmentRepository.findForBusinessEmployeeDay(
                employment.businessId(), employment.employeeId(), day.from(), day.to());
        return new OwnerDayAppointmentsResponse(date, zone.getId(), assembler.toResponses(appointments));
    }

    @Override
    @Transactional
    public OwnerAppointmentResponse complete(UUID userId, UUID appointmentId) {
        return change(userId, appointmentId, Appointment::complete);
    }

    @Override
    @Transactional
    public OwnerAppointmentResponse markNoShow(UUID userId, UUID appointmentId) {
        return change(userId, appointmentId, Appointment::markNoShow);
    }

    private OwnerAppointmentResponse change(
            UUID userId, UUID appointmentId, BiConsumer<Appointment, Instant> action) {
        UUID employeeId = employeeService.getMyEmployment(userId).employeeId();
        Appointment appointment = appointmentRepository.findByIdAndEmployeeId(appointmentId, employeeId)
                .orElseThrow(() -> new ResourceNotFoundException("Appointment", appointmentId));
        action.accept(appointment, clock.instant());
        appointmentRepository.flush();
        return assembler.toResponse(appointment);
    }
}
