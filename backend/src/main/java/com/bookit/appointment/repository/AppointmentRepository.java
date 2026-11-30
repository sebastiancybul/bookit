package com.bookit.appointment.repository;

import com.bookit.appointment.entity.Appointment;
import com.bookit.appointment.entity.AppointmentStatus;
import com.bookit.schedule.slot.BusyRange;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AppointmentRepository extends JpaRepository<Appointment, UUID> {

    Optional<Appointment> findByClientIdAndIdempotencyKey(UUID clientId, UUID idempotencyKey);

    @Query("""
            select new com.bookit.schedule.slot.BusyRange(a.startTime, a.blockedUntil)
            from Appointment a
            where a.employeeId = :employeeId
              and a.status = com.bookit.appointment.entity.AppointmentStatus.CONFIRMED
              and a.startTime < :to
              and a.blockedUntil > :from
            """)
    List<BusyRange> findBusyRanges(
            @Param("employeeId") UUID employeeId,
            @Param("from") Instant from,
            @Param("to") Instant to);

    long countByEmployeeIdAndStatusAndEndTimeAfter(UUID employeeId, AppointmentStatus status, Instant now);

    Optional<Appointment> findByIdAndClientId(UUID id, UUID clientId);

    @Query("""
            select a from Appointment a
            where a.clientId = :clientId
              and a.status = com.bookit.appointment.entity.AppointmentStatus.CONFIRMED
              and a.endTime > :now
            order by a.startTime asc, a.id asc
            """)
    Page<Appointment> findUpcomingForClient(
            @Param("clientId") UUID clientId, @Param("now") Instant now, Pageable pageable);

    @Query("""
            select a from Appointment a
            where a.clientId = :clientId
              and (a.status <> com.bookit.appointment.entity.AppointmentStatus.CONFIRMED or a.endTime <= :now)
            order by a.startTime desc, a.id desc
            """)
    Page<Appointment> findPastForClient(
            @Param("clientId") UUID clientId, @Param("now") Instant now, Pageable pageable);

    Optional<Appointment> findByIdAndBusinessId(UUID id, UUID businessId);

    @Query("""
            select a from Appointment a
            where a.businessId = :businessId
              and a.startTime >= :from
              and a.startTime < :to
            order by a.startTime asc, a.id asc
            """)
    List<Appointment> findForBusinessDay(
            @Param("businessId") UUID businessId,
            @Param("from") Instant from,
            @Param("to") Instant to);

    @Query("""
            select a from Appointment a
            where a.businessId = :businessId
              and a.employeeId = :employeeId
              and a.startTime >= :from
              and a.startTime < :to
            order by a.startTime asc, a.id asc
            """)
    List<Appointment> findForBusinessEmployeeDay(
            @Param("businessId") UUID businessId,
            @Param("employeeId") UUID employeeId,
            @Param("from") Instant from,
            @Param("to") Instant to);

    Optional<Appointment> findByIdAndEmployeeId(UUID id, UUID employeeId);
}
