package com.bookit.appointment.service;

import com.bookit.appointment.dto.ClientAppointmentResponse;
import com.bookit.appointment.dto.ClientAppointmentScope;
import com.bookit.shared.web.PageResponse;
import java.util.UUID;

public interface ClientAppointmentService {

    PageResponse<ClientAppointmentResponse> list(UUID clientId, ClientAppointmentScope scope, int page);

    ClientAppointmentResponse cancel(UUID clientId, UUID appointmentId);
}
