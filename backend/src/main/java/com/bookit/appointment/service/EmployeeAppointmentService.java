package com.bookit.appointment.service;

import com.bookit.appointment.dto.OwnerAppointmentResponse;
import com.bookit.appointment.dto.OwnerDayAppointmentsResponse;
import java.time.LocalDate;
import java.util.UUID;

public interface EmployeeAppointmentService {

    OwnerDayAppointmentsResponse listDay(UUID userId, LocalDate date);

    OwnerAppointmentResponse complete(UUID userId, UUID appointmentId);

    OwnerAppointmentResponse markNoShow(UUID userId, UUID appointmentId);
}
