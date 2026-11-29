package com.bookit.appointment.service;

import com.bookit.appointment.dto.OwnerAppointmentResponse;
import com.bookit.appointment.dto.OwnerDayAppointmentsResponse;
import java.time.LocalDate;
import java.util.UUID;

public interface OwnerAppointmentService {

    OwnerDayAppointmentsResponse listDay(UUID ownerId, LocalDate date, UUID employeeId);

    OwnerAppointmentResponse cancel(UUID ownerId, UUID appointmentId);

    OwnerAppointmentResponse complete(UUID ownerId, UUID appointmentId);

    OwnerAppointmentResponse markNoShow(UUID ownerId, UUID appointmentId);
}
