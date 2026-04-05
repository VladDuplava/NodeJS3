CREATE DATABASE IF NOT EXISTS hotel_db;
USE hotel_db;

CREATE TABLE IF NOT EXISTS rooms (
  id INT AUTO_INCREMENT PRIMARY KEY,
  room_number VARCHAR(10) NOT NULL UNIQUE,
  capacity INT NOT NULL,
  comfort ENUM('люкс', 'напівлюкс', 'звичайний') NOT NULL,
  price DECIMAL(10,2) NOT NULL
);

INSERT INTO rooms (room_number, capacity, comfort, price) VALUES
('101', 2, 'звичайний', 800),
('201', 2, 'напівлюкс', 1500),
('301', 3, 'люкс', 3000);
