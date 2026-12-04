CREATE DATABASE IF NOT EXISTS campus_finder CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE campus_finder;

-- 1. ตารางข้อมูลตึกและพิกัด Google Maps
CREATE TABLE IF NOT EXISTS buildings (
    building_id INT AUTO_INCREMENT PRIMARY KEY,
    building_code VARCHAR(30) NOT NULL,
    building_name VARCHAR(100) NOT NULL,
    latitude DECIMAL(10, 8) NULL,
    longitude DECIMAL(11, 8) NULL
);

-- 2. ตารางข้อมูลห้องเรียนและห้องพักอาจารย์
CREATE TABLE IF NOT EXISTS rooms (
    room_id INT AUTO_INCREMENT PRIMARY KEY,
    room_code VARCHAR(30) NOT NULL,
    room_name VARCHAR(100) NOT NULL,
    room_type ENUM('classroom', 'office') NOT NULL,
    floor INT NOT NULL,
    room_position VARCHAR(255),
    direction_note TEXT,
    floor_plan_img VARCHAR(255),
    building_id INT NOT NULL,
    FOREIGN KEY (building_id) REFERENCES buildings(building_id) ON DELETE RESTRICT
);

-- 3. ตารางข้อมูลอาจารย์ (เชื่อมรหัสตึกและห้องพัก)
CREATE TABLE IF NOT EXISTS lecturers (
    lecturer_id INT AUTO_INCREMENT PRIMARY KEY,
    lecturer_code VARCHAR(30) NOT NULL,
    name VARCHAR(100) NOT NULL,
    building_id INT NOT NULL,
    room_id INT NOT NULL,
    FOREIGN KEY (building_id) REFERENCES buildings(building_id) ON DELETE RESTRICT,
    FOREIGN KEY (room_id) REFERENCES rooms(room_id) ON DELETE RESTRICT
);

-- 4. ตารางผู้ดูแลระบบ (Admin)
CREATE TABLE IF NOT EXISTS admins (
    admin_id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL
);

-- ข้อมูลตัวอย่างหมวดวิชาสาขาวิทยาการคอมพิวเตอร์
INSERT INTO buildings (building_code, building_name, latitude, longitude) VALUES
('CS-01', 'อาคารภาควิชาวิทยาการคอมพิวเตอร์ (CS)', 7.00912000, 100.49910000),
('BSc-01', 'อาคารวิทยาศาสตร์พื้นฐาน (BSc)', 7.00865000, 100.49852000);

INSERT INTO rooms (room_code, room_name, room_type, floor, room_position, direction_note, floor_plan_img, building_id) VALUES
('CS203', 'ห้องปฏิบัติการคอมพิวเตอร์ CS203', 'classroom', 2, 'ฝั่งซ้ายมือติดกระจก', 'เดินขึ้นบันไดหน้าตึกมาชั้น 2 ผ่านห้องน้ำฝั่งขวา ห้องปฏิบัติการอยู่ฝั่งซ้ายมือติดกระจก', 'images/cs203.png', 1),
('CS304', 'ห้องพักอาจารย์ CS304', 'office', 3, 'โซนห้องพักอาจารย์ ประตูที่ 2 ซ้ายมือ', 'ขึ้นลิฟต์โถงกลางมาชั้น 3 เลี้ยวขวาเข้าโซนห้องพักอาจารย์ ห้องอยู่ประตูที่ 2 ซ้ายมือ', 'images/cs304.png', 1),
('BSc605', 'ห้องบรรยาย BSc605', 'classroom', 6, 'สุดทางเดินขวามือ', 'ขึ้นลิฟต์โถงกลางมาชั้น 6 ออกจากลิฟต์เลี้ยวซ้าย เดินตรงไปสุดทางเดิน ห้องอยู่ขวามือ', 'images/bsc605.png', 2);

INSERT INTO lecturers (lecturer_code, name, building_id, room_id) VALUES
('LEC-001', 'อ.สมชาย ใจดี', 1, 2),
('LEC-002', 'อ.สมหญิง รักเรียน', 1, 2);
