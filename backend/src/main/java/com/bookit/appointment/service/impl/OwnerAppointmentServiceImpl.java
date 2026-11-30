package com.bookit.appointment.service.impl;

import com.bookit.appointment.dto.OwnerAppointmentResponse;
import com.bookit.appointment.dto.OwnerDayAppointmentsResponse;
import com.bookit.appointment.entity.Appointment;
import com.bookit.appointment.repository.AppointmentRepository;
import com.bookit.appointment.service.OwnerAppointmentService;
import com.bookit.business.service.BusinessService;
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
public class OwnerAppointmentServiceImpl implements OwnerAppointmentService {

    private final AppointmentRepository appointmentRepository;
    private final BusinessService businessService;
    private final AppointmentResponseAssembler assembler;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public OwnerDayAppointmentsResponse listDay(UUID ownerId, LocalDate date, UUID employeeId) {
        UUID businessId = businessService.getMyBusinessId(ownerId);
        ZoneId zone = businessService.getBookingSettings(businessId).zone();
        DayWindow day = DayWindow.of(date, zone, clock);
        List<Appointment> appointments = employeeId == null
                ? appointmentRepository.findForBusinessDay(businessId, day.from(), day.to())
                : appointmentRepository.findForBusinessEmployeeDay(businessId, employeeId, day.from(), day.to());
        return new OwnerDayAppointmentsResponse(date, zone.getId(), assembler.toResponses(appointments));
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
        return assembler.toResponse(appointment);
    }
}
