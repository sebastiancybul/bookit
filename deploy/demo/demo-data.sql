BEGIN;

TRUNCATE TABLE
    appointments,
    work_schedule_intervals,
    work_schedules,
    employee_offerings,
    employees,
    offerings,
    businesses,
    user_roles,
    users;

INSERT INTO users (id, email, password_hash, first_name, last_name, phone, created_at, created_by, updated_at, updated_by)
SELECT v.id::uuid, v.email, '{bcrypt}$2a$10$vqZDY.oJhLXI3oIAlA7f0OiN0529BXKAho21Qb7d.8qoJMPYuIXDu',
       v.first_name, v.last_name, v.phone, now(), 'demo-data', now(), 'demo-data'
FROM (VALUES
    ('10000000-0000-0000-0000-000000000001', 'klient@demo.pl',      'Anna',     'Kowalska',    '+48500100101'),
    ('10000000-0000-0000-0000-000000000002', 'wlasciciel@demo.pl',  'Marta',    'Nowak',       '+48500100102'),
    ('10000000-0000-0000-0000-000000000003', 'pracownik@demo.pl',   'Kamil',    'Wiśniewski',  '+48500100103'),
    ('10000000-0000-0000-0000-000000000004', 'piotr@demo.pl',       'Piotr',    'Zieliński',   '+48500100104'),
    ('10000000-0000-0000-0000-000000000005', 'ewa@demo.pl',         'Ewa',      'Lewandowska', '+48500100105'),
    ('10000000-0000-0000-0000-000000000006', 'tomasz@demo.pl',      'Tomasz',   'Wójcik',      '+48500100106'),
    ('10000000-0000-0000-0000-000000000007', 'wlasciciel2@demo.pl', 'Jan',      'Kamiński',    '+48500100107'),
    ('10000000-0000-0000-0000-000000000008', 'wlasciciel3@demo.pl', 'Katarzyna','Mazur',       '+48500100108'),
    ('10000000-0000-0000-0000-000000000009', 'wlasciciel4@demo.pl', 'Paweł',    'Krawczyk',    '+48500100109')
) AS v(id, email, first_name, last_name, phone);

INSERT INTO user_roles (user_id, role_id)
SELECT v.user_id::uuid, r.id
FROM (VALUES
    ('10000000-0000-0000-0000-000000000001', 'ROLE_CLIENT'),
    ('10000000-0000-0000-0000-000000000002', 'ROLE_CLIENT'),
    ('10000000-0000-0000-0000-000000000002', 'ROLE_OWNER'),
    ('10000000-0000-0000-0000-000000000003', 'ROLE_CLIENT'),
    ('10000000-0000-0000-0000-000000000003', 'ROLE_EMPLOYEE'),
    ('10000000-0000-0000-0000-000000000004', 'ROLE_CLIENT'),
    ('10000000-0000-0000-0000-000000000005', 'ROLE_CLIENT'),
    ('10000000-0000-0000-0000-000000000006', 'ROLE_CLIENT'),
    ('10000000-0000-0000-0000-000000000007', 'ROLE_CLIENT'),
    ('10000000-0000-0000-0000-000000000007', 'ROLE_OWNER'),
    ('10000000-0000-0000-0000-000000000008', 'ROLE_CLIENT'),
    ('10000000-0000-0000-0000-000000000008', 'ROLE_OWNER'),
    ('10000000-0000-0000-0000-000000000009', 'ROLE_CLIENT'),
    ('10000000-0000-0000-0000-000000000009', 'ROLE_OWNER')
) AS v(user_id, role_name)
JOIN roles r ON r.name = v.role_name;

INSERT INTO businesses (id, owner_id, category_id, name, slug, public_id, description, phone, email,
                        street, city, city_key, postal_code, free_cancellation_hours, slot_interval_minutes,
                        created_at, created_by, updated_at, updated_by)
SELECT v.id::uuid, v.owner_id::uuid, c.id, v.name, v.public_id || '-' || v.slug_name || '-' || v.city_key, v.public_id,
       v.description, v.phone, v.email, v.street, v.city, v.city_key, v.postal_code, 24, v.slot_interval,
       now(), 'demo-data', now(), 'demo-data'
FROM (VALUES
    ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'HAIR_SALON',
     'Atelier Lena', 'atelier-lena', 'atl4n2wa',
     'Salon fryzjerski w centrum Warszawy. Strzyżenie, koloryzacja i modelowanie w spokojnej atmosferze.',
     '+48221234501', 'kontakt@atelierlena.pl', 'ul. Marszałkowska 84', 'Warszawa', 'warszawa', '00-514', 15),
    ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000007', 'BARBER',
     'Brzytwa Barber', 'brzytwa-barber', 'brz7kr4k',
     'Klasyczny barber shop na Kazimierzu. Strzyżenie męskie i pielęgnacja brody.',
     '+48121234502', 'hej@brzytwa.pl', 'ul. Józefa 12', 'Kraków', 'krakow', '31-056', 15),
    ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000008', 'NAILS',
     'Nail Bar Wiśnia', 'nail-bar-wisnia', 'nbw1s3wa',
     'Manicure i pedicure hybrydowy na Mokotowie.',
     '+48221234503', 'wisnia@nailbar.pl', 'ul. Puławska 145', 'Warszawa', 'warszawa', '02-715', 30),
    ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000009', 'MASSAGE',
     'Relaks Masaż', 'relaks-masaz', 'rlx9gd2a',
     'Gabinet masażu w Gdańsku Wrzeszczu. Masaż klasyczny i relaksacyjny.',
     '+48581234504', NULL, 'ul. Grunwaldzka 99', 'Gdańsk', 'gdansk', '80-244', 30)
) AS v(id, owner_id, category_code, name, slug_name, public_id, description, phone, email,
       street, city, city_key, postal_code, slot_interval)
JOIN business_categories c ON c.code = v.category_code;

INSERT INTO offerings (id, business_id, name, description, price_amount, duration_minutes, buffer_minutes,
                       created_at, created_by, updated_at, updated_by)
SELECT v.id::uuid, v.business_id::uuid, v.name, v.description, v.price_amount, v.duration, v.buffer,
       now(), 'demo-data', now(), 'demo-data'
FROM (VALUES
    ('30000000-0000-0000-0000-000000000101', '20000000-0000-0000-0000-000000000001', 'Strzyżenie damskie',  'Mycie, strzyżenie i suszenie.',             12000,  60, 10),
    ('30000000-0000-0000-0000-000000000102', '20000000-0000-0000-0000-000000000001', 'Strzyżenie męskie',   'Strzyżenie maszynką i nożyczkami.',          7000,  30,  5),
    ('30000000-0000-0000-0000-000000000103', '20000000-0000-0000-0000-000000000001', 'Koloryzacja',         'Farbowanie jednolite z pielęgnacją.',       28000, 120, 15),
    ('30000000-0000-0000-0000-000000000104', '20000000-0000-0000-0000-000000000001', 'Modelowanie',         'Modelowanie na szczotce lub lokówce.',       9000,  45,  5),
    ('30000000-0000-0000-0000-000000000201', '20000000-0000-0000-0000-000000000002', 'Strzyżenie męskie',   NULL,                                         8000,  45,  5),
    ('30000000-0000-0000-0000-000000000202', '20000000-0000-0000-0000-000000000002', 'Strzyżenie + broda',  'Strzyżenie i trymowanie brody brzytwą.',    11000,  60,  5),
    ('30000000-0000-0000-0000-000000000301', '20000000-0000-0000-0000-000000000003', 'Manicure hybrydowy',  NULL,                                        12000,  60, 10),
    ('30000000-0000-0000-0000-000000000302', '20000000-0000-0000-0000-000000000003', 'Pedicure hybrydowy',  NULL,                                        15000,  75, 10),
    ('30000000-0000-0000-0000-000000000401', '20000000-0000-0000-0000-000000000004', 'Masaż klasyczny',     'Masaż całego ciała.',                       16000,  60, 15),
    ('30000000-0000-0000-0000-000000000402', '20000000-0000-0000-0000-000000000004', 'Masaż relaksacyjny',  'Masaż ciepłymi olejami.',                   22000,  90, 15)
) AS v(id, business_id, name, description, price_amount, duration, buffer);

INSERT INTO employees (id, business_id, user_id, display_name, position,
                       created_at, created_by, updated_at, updated_by)
SELECT v.id::uuid, v.business_id::uuid, v.user_id::uuid, v.display_name, v.position,
       now(), 'demo-data', now(), 'demo-data'
FROM (VALUES
    ('40000000-0000-0000-0000-000000000101', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Kamil Wiśniewski', 'Fryzjer'),
    ('40000000-0000-0000-0000-000000000102', '20000000-0000-0000-0000-000000000001', NULL,                                   'Magda Lis',        'Starsza stylistka'),
    ('40000000-0000-0000-0000-000000000103', '20000000-0000-0000-0000-000000000001', NULL,                                   'Ola Bąk',          'Stylistka'),
    ('40000000-0000-0000-0000-000000000201', '20000000-0000-0000-0000-000000000002', NULL,                                   'Bartek Nowicki',   'Barber'),
    ('40000000-0000-0000-0000-000000000301', '20000000-0000-0000-0000-000000000003', NULL,                                   'Zuzanna Pawlak',   'Stylistka paznokci'),
    ('40000000-0000-0000-0000-000000000302', '20000000-0000-0000-0000-000000000003', NULL,                                   'Kasia Dudek',      'Stylistka paznokci'),
    ('40000000-0000-0000-0000-000000000401', '20000000-0000-0000-0000-000000000004', NULL,                                   'Paweł Krawczyk',   'Masażysta')
) AS v(id, business_id, user_id, display_name, position);

INSERT INTO employee_offerings (employee_id, offering_id)
SELECT v.employee_id::uuid, v.offering_id::uuid
FROM (VALUES
    ('40000000-0000-0000-0000-000000000101', '30000000-0000-0000-0000-000000000101'),
    ('40000000-0000-0000-0000-000000000101', '30000000-0000-0000-0000-000000000102'),
    ('40000000-0000-0000-0000-000000000101', '30000000-0000-0000-0000-000000000103'),
    ('40000000-0000-0000-0000-000000000101', '30000000-0000-0000-0000-000000000104'),
    ('40000000-0000-0000-0000-000000000102', '30000000-0000-0000-0000-000000000101'),
    ('40000000-0000-0000-0000-000000000102', '30000000-0000-0000-0000-000000000103'),
    ('40000000-0000-0000-0000-000000000102', '30000000-0000-0000-0000-000000000104'),
    ('40000000-0000-0000-0000-000000000103', '30000000-0000-0000-0000-000000000101'),
    ('40000000-0000-0000-0000-000000000103', '30000000-0000-0000-0000-000000000102'),
    ('40000000-0000-0000-0000-000000000103', '30000000-0000-0000-0000-000000000104'),
    ('40000000-0000-0000-0000-000000000201', '30000000-0000-0000-0000-000000000201'),
    ('40000000-0000-0000-0000-000000000201', '30000000-0000-0000-0000-000000000202'),
    ('40000000-0000-0000-0000-000000000301', '30000000-0000-0000-0000-000000000301'),
    ('40000000-0000-0000-0000-000000000301', '30000000-0000-0000-0000-000000000302'),
    ('40000000-0000-0000-0000-000000000302', '30000000-0000-0000-0000-000000000301'),
    ('40000000-0000-0000-0000-000000000401', '30000000-0000-0000-0000-000000000401'),
    ('40000000-0000-0000-0000-000000000401', '30000000-0000-0000-0000-000000000402')
) AS v(employee_id, offering_id);

INSERT INTO work_schedules (id, employee_id, created_at, created_by, updated_at, updated_by)
SELECT ('5' || substr(e.id::text, 2))::uuid, e.id, now(), 'demo-data', now(), 'demo-data'
FROM employees e;

INSERT INTO work_schedule_intervals (work_schedule_id, day_of_week, start_time, end_time)
SELECT ('5' || substr(v.employee_id, 2))::uuid, d.day, v.start_time::time, v.end_time::time
FROM (VALUES
    ('40000000-0000-0000-0000-000000000101', 1, 5, '09:00', '13:00'),
    ('40000000-0000-0000-0000-000000000101', 1, 5, '14:00', '18:00'),
    ('40000000-0000-0000-0000-000000000101', 6, 6, '09:00', '14:00'),
    ('40000000-0000-0000-0000-000000000102', 1, 5, '09:00', '13:00'),
    ('40000000-0000-0000-0000-000000000102', 1, 5, '14:00', '18:00'),
    ('40000000-0000-0000-0000-000000000102', 6, 6, '09:00', '14:00'),
    ('40000000-0000-0000-0000-000000000103', 1, 5, '10:00', '18:00'),
    ('40000000-0000-0000-0000-000000000103', 6, 6, '10:00', '15:00'),
    ('40000000-0000-0000-0000-000000000201', 1, 6, '10:00', '19:00'),
    ('40000000-0000-0000-0000-000000000301', 1, 5, '09:00', '17:00'),
    ('40000000-0000-0000-0000-000000000302', 2, 6, '11:00', '19:00'),
    ('40000000-0000-0000-0000-000000000401', 1, 5, '12:00', '20:00')
) AS v(employee_id, first_day, last_day, start_time, end_time)
CROSS JOIN LATERAL generate_series(v.first_day, v.last_day) AS d(day);

WITH warsaw_today AS (
    SELECT (now() AT TIME ZONE 'Europe/Warsaw')::date AS today
),
anchor AS (
    SELECT CASE WHEN extract(isodow FROM today) <= 5 THEN today
                ELSE today + (8 - extract(isodow FROM today))::int
           END AS weekday
    FROM warsaw_today
),
planned AS (
    SELECT v.id::uuid AS id,
           v.employee_id::uuid AS employee_id,
           v.offering_id::uuid AS offering_id,
           v.client_id::uuid AS client_id,
           (w.day + v.start_at::time) AT TIME ZONE 'Europe/Warsaw' AS start_time,
           v.status,
           v.cancelled_by,
           v.note
    FROM (VALUES
        ('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000102', '30000000-0000-0000-0000-000000000104', '10000000-0000-0000-0000-000000000001', -10, '11:00', 'NO_SHOW',   NULL,       NULL),
        ('60000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000103', '30000000-0000-0000-0000-000000000101', '10000000-0000-0000-0000-000000000001',  -6, '10:00', 'CANCELLED', 'BUSINESS', NULL),
        ('60000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000101', '30000000-0000-0000-0000-000000000102', '10000000-0000-0000-0000-000000000001',  -3, '12:00', 'COMPLETED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000101', '30000000-0000-0000-0000-000000000102', '10000000-0000-0000-0000-000000000004',  -3, '09:00', 'COMPLETED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000102', '30000000-0000-0000-0000-000000000103', '10000000-0000-0000-0000-000000000005',  -3, '10:00', 'COMPLETED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000101', '30000000-0000-0000-0000-000000000101', '10000000-0000-0000-0000-000000000006',  -2, '10:00', 'COMPLETED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000007', '40000000-0000-0000-0000-000000000103', '30000000-0000-0000-0000-000000000104', '10000000-0000-0000-0000-000000000005',  -2, '12:00', 'NO_SHOW',   NULL,       NULL),
        ('60000000-0000-0000-0000-000000000008', '40000000-0000-0000-0000-000000000102', '30000000-0000-0000-0000-000000000101', '10000000-0000-0000-0000-000000000004',  -2, '11:00', 'COMPLETED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000010', '40000000-0000-0000-0000-000000000101', '30000000-0000-0000-0000-000000000102', '10000000-0000-0000-0000-000000000004',   0, '09:00', 'CONFIRMED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000011', '40000000-0000-0000-0000-000000000101', '30000000-0000-0000-0000-000000000101', '10000000-0000-0000-0000-000000000005',   0, '10:00', 'CONFIRMED', NULL,       'Tylko podcięcie końcówek.'),
        ('60000000-0000-0000-0000-000000000012', '40000000-0000-0000-0000-000000000101', '30000000-0000-0000-0000-000000000104', '10000000-0000-0000-0000-000000000006',   0, '12:00', 'CONFIRMED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000013', '40000000-0000-0000-0000-000000000101', '30000000-0000-0000-0000-000000000103', '10000000-0000-0000-0000-000000000004',   0, '15:00', 'CONFIRMED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000014', '40000000-0000-0000-0000-000000000102', '30000000-0000-0000-0000-000000000103', '10000000-0000-0000-0000-000000000006',   0, '09:30', 'CONFIRMED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000015', '40000000-0000-0000-0000-000000000102', '30000000-0000-0000-0000-000000000101', '10000000-0000-0000-0000-000000000005',   0, '14:30', 'CONFIRMED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000016', '40000000-0000-0000-0000-000000000102', '30000000-0000-0000-0000-000000000104', '10000000-0000-0000-0000-000000000006',   0, '16:00', 'CANCELLED', 'BUSINESS', NULL),
        ('60000000-0000-0000-0000-000000000017', '40000000-0000-0000-0000-000000000103', '30000000-0000-0000-0000-000000000101', '10000000-0000-0000-0000-000000000004',   0, '10:30', 'CONFIRMED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000018', '40000000-0000-0000-0000-000000000103', '30000000-0000-0000-0000-000000000102', '10000000-0000-0000-0000-000000000005',   0, '12:00', 'CONFIRMED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000019', '40000000-0000-0000-0000-000000000103', '30000000-0000-0000-0000-000000000104', '10000000-0000-0000-0000-000000000006',   0, '15:00', 'CONFIRMED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000020', '40000000-0000-0000-0000-000000000103', '30000000-0000-0000-0000-000000000102', '10000000-0000-0000-0000-000000000004',   0, '17:15', 'CONFIRMED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000030', '40000000-0000-0000-0000-000000000101', '30000000-0000-0000-0000-000000000102', '10000000-0000-0000-0000-000000000001',   1, '09:00', 'CONFIRMED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000031', '40000000-0000-0000-0000-000000000101', '30000000-0000-0000-0000-000000000101', '10000000-0000-0000-0000-000000000005',   1, '11:00', 'CONFIRMED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000032', '40000000-0000-0000-0000-000000000102', '30000000-0000-0000-0000-000000000103', '10000000-0000-0000-0000-000000000004',   1, '10:00', 'CONFIRMED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000033', '40000000-0000-0000-0000-000000000103', '30000000-0000-0000-0000-000000000104', '10000000-0000-0000-0000-000000000006',   1, '14:00', 'CONFIRMED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000034', '40000000-0000-0000-0000-000000000102', '30000000-0000-0000-0000-000000000104', '10000000-0000-0000-0000-000000000005',   2, '10:00', 'CONFIRMED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000035', '40000000-0000-0000-0000-000000000101', '30000000-0000-0000-0000-000000000102', '10000000-0000-0000-0000-000000000006',   2, '15:00', 'CONFIRMED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000036', '40000000-0000-0000-0000-000000000102', '30000000-0000-0000-0000-000000000101', '10000000-0000-0000-0000-000000000001',   5, '11:00', 'CONFIRMED', NULL,       'Proszę o delikatne cieniowanie.'),
        ('60000000-0000-0000-0000-000000000037', '40000000-0000-0000-0000-000000000103', '30000000-0000-0000-0000-000000000104', '10000000-0000-0000-0000-000000000001',   7, '12:00', 'CANCELLED', 'CLIENT',   NULL),
        ('60000000-0000-0000-0000-000000000040', '40000000-0000-0000-0000-000000000201', '30000000-0000-0000-0000-000000000202', '10000000-0000-0000-0000-000000000001',  -5, '16:00', 'COMPLETED', NULL,       NULL),
        ('60000000-0000-0000-0000-000000000041', '40000000-0000-0000-0000-000000000301', '30000000-0000-0000-0000-000000000301', '10000000-0000-0000-0000-000000000001',   3, '13:00', 'CONFIRMED', NULL,       NULL)
    ) AS v(id, employee_id, offering_id, client_id, day_offset, start_at, status, cancelled_by, note)
    CROSS JOIN anchor a
    CROSS JOIN LATERAL (
        SELECT d::date AS day
        FROM generate_series(a.weekday - 21, a.weekday + 21, interval '1 day') AS d
        WHERE extract(isodow FROM d) <= 5
          AND (v.day_offset >= 0 AND d >= a.weekday OR v.day_offset < 0 AND d < a.weekday)
        ORDER BY CASE WHEN v.day_offset >= 0 THEN d - a.weekday ELSE a.weekday - d END
        OFFSET abs(v.day_offset) - CASE WHEN v.day_offset < 0 THEN 1 ELSE 0 END
        LIMIT 1
    ) AS w
)
INSERT INTO appointments (id, business_id, employee_id, offering_id, client_id, start_time, end_time, blocked_until,
                          status, offering_name, price_amount, currency, client_note, idempotency_key,
                          cancelled_at, cancelled_by, created_at, created_by, updated_at, updated_by)
SELECT p.id, o.business_id, p.employee_id, p.offering_id, p.client_id,
       p.start_time,
       p.start_time + make_interval(mins => o.duration_minutes),
       p.start_time + make_interval(mins => o.duration_minutes + o.buffer_minutes),
       p.status, o.name, o.price_amount, o.currency, p.note, gen_random_uuid(),
       CASE WHEN p.status = 'CANCELLED' THEN least(now(), p.start_time - interval '1 day') END,
       p.cancelled_by,
       least(now(), p.start_time) - interval '7 days', 'demo-data',
       greatest(least(now(), p.start_time) - interval '1 day',
                CASE WHEN p.status = 'CANCELLED' THEN least(now(), p.start_time - interval '1 day') END), 'demo-data'
FROM planned p
JOIN offerings o ON o.id = p.offering_id;

COMMIT;
