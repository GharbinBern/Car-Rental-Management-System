-- Sample data: correct the faults in the first set, and add five African cities.
-- Everything is found by its code, never by its number, so this works on any copy.

-- All rows so far are samples. A car's status now comes from its rentals and workshop visits.
UPDATE Rental SET is_sample = TRUE;
UPDATE VehicleMaintenance SET is_sample = TRUE;
UPDATE Vehicle SET status = 'Available';

UPDATE Vehicle SET body_style = 'saloon' WHERE vehicle_code IN ('LON-RR001', 'LON-RR002', 'LON-BN002', 'LON-MB001', 'LON-TS001', 'PAR-MB001', 'PAR-PO001', 'DXB-RR001', 'MIL-AU001', 'GVA-PO001');
UPDATE Vehicle SET body_style = 'coupe' WHERE vehicle_code IN ('LON-BN001', 'LON-AM001', 'MON-MA001', 'DXB-PO001', 'MIL-BM001', 'GVA-BN001', 'GVA-RR001');
UPDATE Vehicle SET body_style = 'convertible' WHERE vehicle_code IN ('LON-PO001', 'PAR-FE001', 'PAR-LB001', 'MON-FE001', 'DXB-FE001');
UPDATE Vehicle SET body_style = 'suv' WHERE vehicle_code IN ('MON-LB001', 'MON-RR001', 'MON-PO001', 'DXB-LB001', 'DXB-BN001', 'DXB-MB001', 'MIL-MA001', 'GVA-BM001', 'GVA-TS001');
UPDATE Vehicle SET body_style = 'super' WHERE vehicle_code IN ('PAR-FE002', 'PAR-AU001', 'MIL-FE001', 'MIL-LB001', 'GVA-MA001');

-- Two sample customers had names too close to real public figures
UPDATE Customer SET first_name = 'Karim', last_name = 'Nasser', email = 'k.nasser@example.com' WHERE customer_code = 'CUST003';
UPDATE Customer SET first_name = 'Omar', last_name = 'Haddad', email = 'o.haddad@example.com' WHERE customer_code = 'CUST021';

-- Service records that were attached to the wrong car
UPDATE VehicleMaintenance SET vehicle_id = (SELECT vehicle_id FROM Vehicle WHERE vehicle_code = 'MON-MA001') WHERE description LIKE 'GranTurismo 20,000%';
UPDATE VehicleMaintenance SET vehicle_id = (SELECT vehicle_id FROM Vehicle WHERE vehicle_code = 'DXB-LB001') WHERE description LIKE 'Full service — Lamborghini%';
UPDATE VehicleMaintenance SET vehicle_id = (SELECT vehicle_id FROM Vehicle WHERE vehicle_code = 'DXB-BN001') WHERE description LIKE 'Annual service and brake upgrade';
UPDATE VehicleMaintenance SET vehicle_id = (SELECT vehicle_id FROM Vehicle WHERE vehicle_code = 'DXB-MB001') WHERE description LIKE 'G63 off-road%';
UPDATE VehicleMaintenance SET vehicle_id = (SELECT vehicle_id FROM Vehicle WHERE vehicle_code = 'MIL-AU001') WHERE description LIKE 'RS7 annual%';
UPDATE VehicleMaintenance SET vehicle_id = (SELECT vehicle_id FROM Vehicle WHERE vehicle_code = 'MIL-BM001') WHERE description LIKE 'M8 Competition full%';
UPDATE VehicleMaintenance SET vehicle_id = (SELECT vehicle_id FROM Vehicle WHERE vehicle_code = 'GVA-PO001') WHERE description LIKE 'Taycan 720S%';
UPDATE VehicleMaintenance SET vehicle_id = (SELECT vehicle_id FROM Vehicle WHERE vehicle_code = 'PAR-MB001') WHERE description LIKE 'Wheel alignment%';
UPDATE VehicleMaintenance SET description = 'Taycan Turbo GT 15,000 km scheduled service' WHERE description LIKE 'Taycan 720S%';

-- Reviews that described another car
UPDATE Rental r JOIN ReviewRatings w ON w.rental_id = r.rental_id
SET r.vehicle_id = (SELECT vehicle_id FROM Vehicle WHERE vehicle_code = 'GVA-RR001') WHERE w.review_text LIKE 'Spectre in Geneva%';
UPDATE ReviewRatings SET review_text = 'The Portofino was perfect for the coast road, and the Monaco team had it ready early.' WHERE review_text LIKE 'Cullinan in Monaco%';
UPDATE ReviewRatings SET review_text = 'The Huracán Spyder in Paris was a dream. Pick-up took five minutes.' WHERE review_text LIKE 'Ferrari SF90 in Paris%';
UPDATE ReviewRatings SET review_text = 'A calm, quiet week in the Phantom. Excellent service from start to finish.' WHERE review_text LIKE 'Cayenne Turbo GT in Monaco%';

-- Move the finished rentals, payments, reviews and services up to the recent past
UPDATE Payment p JOIN Rental r ON r.rental_id = p.rental_id
SET p.payment_date = p.payment_date + INTERVAL DATEDIFF(CURRENT_DATE, '2026-05-14') DAY WHERE r.status = 'Completed';
UPDATE ReviewRatings SET review_date = review_date + INTERVAL DATEDIFF(CURRENT_DATE, '2026-05-14') DAY;
UPDATE VehicleMaintenance SET maintenance_date = maintenance_date + INTERVAL DATEDIFF(CURRENT_DATE, '2026-05-14') DAY;
UPDATE Rental
SET pickup_datetime = pickup_datetime + INTERVAL DATEDIFF(CURRENT_DATE, '2026-05-14') DAY,
    return_datetime = return_datetime + INTERVAL DATEDIFF(CURRENT_DATE, '2026-05-14') DAY,
    actual_return_datetime = actual_return_datetime + INTERVAL DATEDIFF(CURRENT_DATE, '2026-05-14') DAY
WHERE status = 'Completed';

-- Cars on the road and bookings, counted in days from today
UPDATE Rental r JOIN Vehicle v ON v.vehicle_id = r.vehicle_id SET r.pickup_datetime = CURRENT_DATE - INTERVAL 18 DAY + INTERVAL 10 HOUR, r.return_datetime = CURRENT_DATE + INTERVAL 7 DAY + INTERVAL 10 HOUR WHERE v.vehicle_code = 'LON-BN001' AND r.status = 'Active';
UPDATE Rental r JOIN Vehicle v ON v.vehicle_id = r.vehicle_id SET r.pickup_datetime = CURRENT_DATE - INTERVAL 13 DAY + INTERVAL 10 HOUR, r.return_datetime = CURRENT_DATE + INTERVAL 14 DAY + INTERVAL 10 HOUR WHERE v.vehicle_code = 'LON-MB001' AND r.status = 'Active';
UPDATE Rental r JOIN Vehicle v ON v.vehicle_id = r.vehicle_id SET r.pickup_datetime = CURRENT_DATE - INTERVAL 8 DAY + INTERVAL 10 HOUR, r.return_datetime = CURRENT_DATE + INTERVAL 13 DAY + INTERVAL 10 HOUR WHERE v.vehicle_code = 'PAR-FE002' AND r.status = 'Active';
UPDATE Rental r JOIN Vehicle v ON v.vehicle_id = r.vehicle_id SET r.pickup_datetime = CURRENT_DATE - INTERVAL 6 DAY + INTERVAL 10 HOUR, r.return_datetime = CURRENT_DATE + INTERVAL 8 DAY + INTERVAL 10 HOUR WHERE v.vehicle_code = 'MON-MA001' AND r.status = 'Active';
UPDATE Rental r JOIN Vehicle v ON v.vehicle_id = r.vehicle_id SET r.pickup_datetime = CURRENT_DATE - INTERVAL 4 DAY + INTERVAL 10 HOUR, r.return_datetime = CURRENT_DATE + INTERVAL 11 DAY + INTERVAL 10 HOUR WHERE v.vehicle_code = 'DXB-BN001' AND r.status = 'Active';
UPDATE Rental r JOIN Vehicle v ON v.vehicle_id = r.vehicle_id SET r.pickup_datetime = CURRENT_DATE - INTERVAL 3 DAY + INTERVAL 10 HOUR, r.return_datetime = CURRENT_DATE + INTERVAL 4 DAY + INTERVAL 10 HOUR WHERE v.vehicle_code = 'DXB-FE001' AND r.status = 'Active';
UPDATE Rental r JOIN Vehicle v ON v.vehicle_id = r.vehicle_id SET r.pickup_datetime = CURRENT_DATE - INTERVAL 2 DAY + INTERVAL 10 HOUR, r.return_datetime = CURRENT_DATE + INTERVAL 5 DAY + INTERVAL 10 HOUR WHERE v.vehicle_code = 'GVA-BM001' AND r.status = 'Active';
UPDATE Rental r JOIN Vehicle v ON v.vehicle_id = r.vehicle_id SET r.pickup_datetime = CURRENT_DATE + INTERVAL 13 DAY + INTERVAL 10 HOUR, r.return_datetime = CURRENT_DATE + INTERVAL 20 DAY + INTERVAL 10 HOUR WHERE v.vehicle_code = 'LON-RR001' AND r.status = 'Reserved';
UPDATE Rental r JOIN Vehicle v ON v.vehicle_id = r.vehicle_id SET r.pickup_datetime = CURRENT_DATE + INTERVAL 15 DAY + INTERVAL 10 HOUR, r.return_datetime = CURRENT_DATE + INTERVAL 18 DAY + INTERVAL 10 HOUR WHERE v.vehicle_code = 'PAR-FE001' AND r.status = 'Reserved';
UPDATE Rental r JOIN Vehicle v ON v.vehicle_id = r.vehicle_id SET r.pickup_datetime = CURRENT_DATE + INTERVAL 18 DAY + INTERVAL 10 HOUR, r.return_datetime = CURRENT_DATE + INTERVAL 25 DAY + INTERVAL 10 HOUR WHERE v.vehicle_code = 'GVA-RR001' AND r.status = 'Reserved';
UPDATE Rental r JOIN Vehicle v ON v.vehicle_id = r.vehicle_id SET r.pickup_datetime = CURRENT_DATE + INTERVAL 23 DAY + INTERVAL 10 HOUR, r.return_datetime = CURRENT_DATE + INTERVAL 30 DAY + INTERVAL 10 HOUR WHERE v.vehicle_code = 'MON-RR001' AND r.status = 'Reserved';
UPDATE Rental r JOIN Vehicle v ON v.vehicle_id = r.vehicle_id SET r.pickup_datetime = CURRENT_DATE + INTERVAL 28 DAY + INTERVAL 10 HOUR, r.return_datetime = CURRENT_DATE + INTERVAL 35 DAY + INTERVAL 10 HOUR WHERE v.vehicle_code = 'MIL-FE001' AND r.status = 'Reserved';
UPDATE Rental r JOIN Vehicle v ON v.vehicle_id = r.vehicle_id SET r.pickup_datetime = CURRENT_DATE + INTERVAL 34 DAY + INTERVAL 10 HOUR, r.return_datetime = CURRENT_DATE + INTERVAL 41 DAY + INTERVAL 10 HOUR WHERE v.vehicle_code = 'MIL-BM001' AND r.status = 'Reserved';

-- The Audi is in the workshop for a few days
INSERT INTO VehicleMaintenance (vehicle_id, description, maintenance_date, finish_date, cost, performed_by, is_sample)
SELECT vehicle_id, 'New brake discs and annual service', CURRENT_DATE - INTERVAL 3 DAY, CURRENT_DATE + INTERVAL 5 DAY, 2650.00, 'Audi Centre Paris', TRUE
FROM Vehicle WHERE vehicle_code = 'PAR-AU001';

-- Five new cities
INSERT INTO Branch (branch_code, name, address, city, country, phone) VALUES
('ACC007', 'Accra Airport City', 'Airport City', 'Accra', 'Ghana', '+233-30-000-0007'),
('KMS008', 'Kumasi Ahodwo', 'Ahodwo', 'Kumasi', 'Ghana', '+233-32-000-0008'),
('LOS009', 'Lagos Victoria Island', 'Victoria Island', 'Lagos', 'Nigeria', '+234-1-000-0009'),
('NBO010', 'Nairobi Westlands', 'Westlands', 'Nairobi', 'Kenya', '+254-20-000-0010'),
('CPT011', 'Cape Town Waterfront', 'V&A Waterfront', 'Cape Town', 'South Africa', '+27-21-000-0011');

INSERT INTO Vehicle (vehicle_code, brand, model, type, fuel_type, transmission, plate_number, status, branch_id, daily_rate, seating_capacity, large_luggage_capacity, small_luggage_capacity, door_count, has_air_conditioning, body_style)
SELECT 'ACC-TY001', 'Toyota', 'Land Cruiser 300', 'SUV', 'Diesel', 'Automatic', 'GR 3001-26', 'Available', (SELECT branch_id FROM Branch WHERE branch_code = 'ACC007'), 420.00, 7, 3, 4, 5, TRUE, 'suv'
UNION ALL SELECT 'ACC-MB001', 'Mercedes-Benz', 'G63 AMG', 'SUV', 'Gasoline', 'Automatic', 'GR 3002-26', 'Available', (SELECT branch_id FROM Branch WHERE branch_code = 'ACC007'), 900.00, 5, 3, 4, 5, TRUE, 'suv'
UNION ALL SELECT 'ACC-RR001', 'Range Rover', 'Autobiography', 'Luxury SUV', 'Hybrid', 'Automatic', 'GR 3003-26', 'Available', (SELECT branch_id FROM Branch WHERE branch_code = 'ACC007'), 780.00, 5, 3, 4, 5, TRUE, 'suv'
UNION ALL SELECT 'ACC-BM001', 'BMW', '7 Series', 'Luxury', 'Hybrid', 'Automatic', 'GR 3004-26', 'Available', (SELECT branch_id FROM Branch WHERE branch_code = 'ACC007'), 520.00, 5, 1, 2, 4, TRUE, 'saloon'
UNION ALL SELECT 'KMS-TY001', 'Toyota', 'Land Cruiser Prado', 'SUV', 'Diesel', 'Automatic', 'AS 3001-26', 'Available', (SELECT branch_id FROM Branch WHERE branch_code = 'KMS008'), 260.00, 7, 3, 4, 5, TRUE, 'suv'
UNION ALL SELECT 'KMS-LX001', 'Lexus', 'LX 600', 'Luxury SUV', 'Gasoline', 'Automatic', 'AS 3002-26', 'Available', (SELECT branch_id FROM Branch WHERE branch_code = 'KMS008'), 480.00, 7, 3, 4, 5, TRUE, 'suv'
UNION ALL SELECT 'KMS-MB001', 'Mercedes-Benz', 'E-Class', 'Luxury', 'Hybrid', 'Automatic', 'AS 3003-26', 'Available', (SELECT branch_id FROM Branch WHERE branch_code = 'KMS008'), 240.00, 5, 1, 2, 4, TRUE, 'saloon'
UNION ALL SELECT 'LOS-MB001', 'Mercedes-Maybach', 'GLS 600', 'Luxury SUV', 'Gasoline', 'Automatic', 'LOS 301 PD', 'Available', (SELECT branch_id FROM Branch WHERE branch_code = 'LOS009'), 1150.00, 4, 3, 4, 5, TRUE, 'suv'
UNION ALL SELECT 'LOS-RR001', 'Range Rover', 'Sport', 'Luxury SUV', 'Hybrid', 'Automatic', 'LOS 302 PD', 'Available', (SELECT branch_id FROM Branch WHERE branch_code = 'LOS009'), 620.00, 5, 3, 4, 5, TRUE, 'suv'
UNION ALL SELECT 'LOS-PO001', 'Porsche', 'Panamera 4S', 'Luxury', 'Gasoline', 'Automatic', 'LOS 303 PD', 'Available', (SELECT branch_id FROM Branch WHERE branch_code = 'LOS009'), 680.00, 4, 1, 2, 4, TRUE, 'saloon'
UNION ALL SELECT 'NBO-LR001', 'Land Rover', 'Defender 110', 'SUV', 'Diesel', 'Automatic', 'NBO 301 PD', 'Available', (SELECT branch_id FROM Branch WHERE branch_code = 'NBO010'), 320.00, 7, 3, 4, 5, TRUE, 'suv'
UNION ALL SELECT 'NBO-TY001', 'Toyota', 'Land Cruiser 300', 'SUV', 'Diesel', 'Automatic', 'NBO 302 PD', 'Available', (SELECT branch_id FROM Branch WHERE branch_code = 'NBO010'), 400.00, 7, 3, 4, 5, TRUE, 'suv'
UNION ALL SELECT 'NBO-MB001', 'Mercedes-Benz', 'GLS 450', 'Luxury SUV', 'Gasoline', 'Automatic', 'NBO 303 PD', 'Available', (SELECT branch_id FROM Branch WHERE branch_code = 'NBO010'), 420.00, 7, 3, 4, 5, TRUE, 'suv'
UNION ALL SELECT 'CPT-PO001', 'Porsche', '911 Cabriolet', 'Convertible', 'Gasoline', 'Automatic', 'CPT 301 PD', 'Available', (SELECT branch_id FROM Branch WHERE branch_code = 'CPT011'), 620.00, 4, 1, 2, 2, TRUE, 'convertible'
UNION ALL SELECT 'CPT-LR001', 'Land Rover', 'Defender 110', 'SUV', 'Diesel', 'Automatic', 'CPT 302 PD', 'Available', (SELECT branch_id FROM Branch WHERE branch_code = 'CPT011'), 300.00, 7, 3, 4, 5, TRUE, 'suv'
UNION ALL SELECT 'CPT-JG001', 'Jaguar', 'F-Type', 'Convertible', 'Gasoline', 'Automatic', 'CPT 303 PD', 'Available', (SELECT branch_id FROM Branch WHERE branch_code = 'CPT011'), 380.00, 2, 1, 2, 2, TRUE, 'convertible';

INSERT INTO Customer (customer_code, first_name, last_name, email, phone, date_of_birth, license_number, country_of_residence, is_loyalty_member) VALUES
('CUST026', 'Kwame', 'Boateng', 'k.boateng@example.com', '+233-20-000-0026', '1984-02-11', 'GH-DL-026', 'Ghana', FALSE),
('CUST027', 'Nana', 'Adjei', 'n.adjei@example.com', '+233-20-000-0027', '1979-10-03', 'GH-DL-027', 'Ghana', FALSE),
('CUST028', 'Abena', 'Osei', 'a.osei@example.com', '+233-20-000-0028', '1991-06-24', 'GH-DL-028', 'Ghana', FALSE),
('CUST029', 'Wanjiru', 'Kamau', 'w.kamau@example.com', '+254-70-000-0029', '1987-01-19', 'KE-DL-029', 'Kenya', FALSE),
('CUST030', 'Lerato', 'Dlamini', 'l.dlamini@example.com', '+27-82-000-0030', '1990-09-08', 'ZA-DL-030', 'South Africa', FALSE),
('CUST031', 'Efua', 'Sarpong', 'e.sarpong@example.com', '+233-20-000-0031', '1988-12-02', 'GH-DL-031', 'Ghana', FALSE),
('CUST032', 'Chidi', 'Eze', 'c.eze@example.com', '+234-80-000-0032', '1982-05-30', 'NG-DL-032', 'Nigeria', FALSE);

INSERT INTO Rental (vehicle_id, customer_id, pickup_branch_id, return_branch_id, pickup_datetime, return_datetime, actual_return_datetime, status, booked_via, is_sample)
SELECT v.vehicle_id, c.customer_id, v.branch_id, v.branch_id, CURRENT_DATE - INTERVAL 4 DAY + INTERVAL 10 HOUR, CURRENT_DATE + INTERVAL 6 DAY + INTERVAL 10 HOUR, NULL, 'Active', 'Website', TRUE FROM Vehicle v JOIN Customer c ON c.customer_code = 'CUST026' WHERE v.vehicle_code = 'ACC-TY001'
UNION ALL SELECT v.vehicle_id, c.customer_id, v.branch_id, v.branch_id, CURRENT_DATE - INTERVAL 5 DAY + INTERVAL 10 HOUR, CURRENT_DATE + INTERVAL 9 DAY + INTERVAL 10 HOUR, NULL, 'Active', 'Website', TRUE FROM Vehicle v JOIN Customer c ON c.customer_code = 'CUST029' WHERE v.vehicle_code = 'NBO-LR001'
UNION ALL SELECT v.vehicle_id, c.customer_id, v.branch_id, v.branch_id, CURRENT_DATE + INTERVAL 10 DAY + INTERVAL 10 HOUR, CURRENT_DATE + INTERVAL 14 DAY + INTERVAL 10 HOUR, NULL, 'Reserved', 'Website', TRUE FROM Vehicle v JOIN Customer c ON c.customer_code = 'CUST027' WHERE v.vehicle_code = 'ACC-MB001'
UNION ALL SELECT v.vehicle_id, c.customer_id, v.branch_id, v.branch_id, CURRENT_DATE + INTERVAL 8 DAY + INTERVAL 10 HOUR, CURRENT_DATE + INTERVAL 12 DAY + INTERVAL 10 HOUR, NULL, 'Reserved', 'Website', TRUE FROM Vehicle v JOIN Customer c ON c.customer_code = 'CUST028' WHERE v.vehicle_code = 'KMS-TY001'
UNION ALL SELECT v.vehicle_id, c.customer_id, v.branch_id, v.branch_id, CURRENT_DATE + INTERVAL 11 DAY + INTERVAL 10 HOUR, CURRENT_DATE + INTERVAL 17 DAY + INTERVAL 10 HOUR, NULL, 'Reserved', 'Website', TRUE FROM Vehicle v JOIN Customer c ON c.customer_code = 'CUST030' WHERE v.vehicle_code = 'CPT-PO001'
UNION ALL SELECT v.vehicle_id, c.customer_id, v.branch_id, v.branch_id, CURRENT_DATE - INTERVAL 33 DAY + INTERVAL 10 HOUR, CURRENT_DATE - INTERVAL 28 DAY + INTERVAL 10 HOUR, CURRENT_DATE - INTERVAL 28 DAY + INTERVAL 10 HOUR, 'Completed', 'Website', TRUE FROM Vehicle v JOIN Customer c ON c.customer_code = 'CUST031' WHERE v.vehicle_code = 'ACC-RR001'
UNION ALL SELECT v.vehicle_id, c.customer_id, v.branch_id, v.branch_id, CURRENT_DATE - INTERVAL 46 DAY + INTERVAL 10 HOUR, CURRENT_DATE - INTERVAL 42 DAY + INTERVAL 10 HOUR, CURRENT_DATE - INTERVAL 42 DAY + INTERVAL 10 HOUR, 'Completed', 'Website', TRUE FROM Vehicle v JOIN Customer c ON c.customer_code = 'CUST032' WHERE v.vehicle_code = 'LOS-MB001'
UNION ALL SELECT v.vehicle_id, c.customer_id, v.branch_id, v.branch_id, CURRENT_DATE - INTERVAL 61 DAY + INTERVAL 10 HOUR, CURRENT_DATE - INTERVAL 54 DAY + INTERVAL 10 HOUR, CURRENT_DATE - INTERVAL 54 DAY + INTERVAL 10 HOUR, 'Completed', 'Website', TRUE FROM Vehicle v JOIN Customer c ON c.customer_code = 'CUST028' WHERE v.vehicle_code = 'KMS-LX001'
UNION ALL SELECT v.vehicle_id, c.customer_id, v.branch_id, v.branch_id, CURRENT_DATE - INTERVAL 75 DAY + INTERVAL 10 HOUR, CURRENT_DATE - INTERVAL 68 DAY + INTERVAL 10 HOUR, CURRENT_DATE - INTERVAL 68 DAY + INTERVAL 10 HOUR, 'Completed', 'Website', TRUE FROM Vehicle v JOIN Customer c ON c.customer_code = 'CUST029' WHERE v.vehicle_code = 'NBO-TY001'
UNION ALL SELECT v.vehicle_id, c.customer_id, v.branch_id, v.branch_id, CURRENT_DATE - INTERVAL 90 DAY + INTERVAL 10 HOUR, CURRENT_DATE - INTERVAL 83 DAY + INTERVAL 10 HOUR, CURRENT_DATE - INTERVAL 83 DAY + INTERVAL 10 HOUR, 'Completed', 'Website', TRUE FROM Vehicle v JOIN Customer c ON c.customer_code = 'CUST030' WHERE v.vehicle_code = 'CPT-LR001'
UNION ALL SELECT v.vehicle_id, c.customer_id, v.branch_id, v.branch_id, CURRENT_DATE - INTERVAL 24 DAY + INTERVAL 10 HOUR, CURRENT_DATE - INTERVAL 21 DAY + INTERVAL 10 HOUR, CURRENT_DATE - INTERVAL 21 DAY + INTERVAL 10 HOUR, 'Completed', 'Website', TRUE FROM Vehicle v JOIN Customer c ON c.customer_code = 'CUST025' WHERE v.vehicle_code = 'LOS-RR001'
UNION ALL SELECT v.vehicle_id, c.customer_id, v.branch_id, v.branch_id, CURRENT_DATE - INTERVAL 19 DAY + INTERVAL 10 HOUR, CURRENT_DATE - INTERVAL 16 DAY + INTERVAL 10 HOUR, CURRENT_DATE - INTERVAL 16 DAY + INTERVAL 10 HOUR, 'Completed', 'Website', TRUE FROM Vehicle v JOIN Customer c ON c.customer_code = 'CUST019' WHERE v.vehicle_code = 'ACC-BM001';

INSERT INTO VehicleMaintenance (vehicle_id, description, maintenance_date, cost, performed_by, is_sample)
SELECT vehicle_id, 'Annual service', CURRENT_DATE - INTERVAL 40 DAY, 740.00, 'Prestige Drive workshop', TRUE FROM Vehicle WHERE vehicle_code = 'ACC-MB001'
UNION ALL SELECT vehicle_id, 'New tyres and wheel alignment', CURRENT_DATE - INTERVAL 26 DAY, 1180.00, 'Prestige Drive workshop', TRUE FROM Vehicle WHERE vehicle_code = 'ACC-RR001'
UNION ALL SELECT vehicle_id, '10,000 km service', CURRENT_DATE - INTERVAL 52 DAY, 320.00, 'Prestige Drive workshop', TRUE FROM Vehicle WHERE vehicle_code = 'KMS-TY001'
UNION ALL SELECT vehicle_id, 'Annual service', CURRENT_DATE - INTERVAL 70 DAY, 890.00, 'Prestige Drive workshop', TRUE FROM Vehicle WHERE vehicle_code = 'LOS-PO001'
UNION ALL SELECT vehicle_id, 'Suspension check after safari use', CURRENT_DATE - INTERVAL 64 DAY, 410.00, 'Prestige Drive workshop', TRUE FROM Vehicle WHERE vehicle_code = 'NBO-TY001'
UNION ALL SELECT vehicle_id, 'Roof mechanism repair', CURRENT_DATE - INTERVAL 35 DAY, 960.00, 'Prestige Drive workshop', TRUE FROM Vehicle WHERE vehicle_code = 'CPT-JG001';

-- Every price is days times the daily rate, and every car leaves from its own city
UPDATE Rental r JOIN Vehicle v ON v.vehicle_id = r.vehicle_id
SET r.total_cost = GREATEST(1, DATEDIFF(r.return_datetime, r.pickup_datetime)) * v.daily_rate,
    r.pickup_branch_id = v.branch_id,
    r.return_branch_id = CASE WHEN r.is_one_way THEN r.return_branch_id ELSE v.branch_id END;
UPDATE Rental SET payment_due_at_pickup = total_cost - deposit_paid_online;
UPDATE Payment p JOIN Rental r ON r.rental_id = p.rental_id
SET p.amount = r.payment_due_at_pickup WHERE p.amount <> r.deposit_paid_online;
UPDATE Payment p JOIN Rental r ON r.rental_id = p.rental_id
SET p.payment_date = DATE(r.pickup_datetime) - INTERVAL 7 DAY WHERE r.status = 'Active';

INSERT INTO app_state (name, value) VALUES ('sample_data_date', CURRENT_DATE);
