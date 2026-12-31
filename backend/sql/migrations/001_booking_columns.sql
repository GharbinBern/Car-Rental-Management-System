-- Columns that the booking rules and the new pages need
ALTER TABLE Vehicle ADD COLUMN body_style VARCHAR(20);
ALTER TABLE VehicleMaintenance ADD COLUMN finish_date DATE NULL;
ALTER TABLE VehicleMaintenance ADD COLUMN is_sample BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE Rental ADD COLUMN is_sample BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE IF NOT EXISTS app_state (name VARCHAR(50) PRIMARY KEY, value VARCHAR(50) NOT NULL);
