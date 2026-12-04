require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const imagesDir = path.join(__dirname, 'public', 'images');
fs.mkdirSync(imagesDir, { recursive: true });

const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, imagesDir),
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        const base = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
        cb(null, `${Date.now()}-${base}${ext}`);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
        if (allowed.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('รองรับเฉพาะไฟล์รูปภาพ (.png, .jpg, .webp, .gif) เท่านั้น'));
        }
    }
});

const db = mysql.createPool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 4000,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'campus_finder',
    ssl: process.env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
    waitForConnections: true,
    connectionLimit: 10
});

const activeTokens = new Map();

function requireAdmin(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token || !activeTokens.has(token)) {
        return res.status(401).json({ success: false, message: 'กรุณาเข้าสู่ระบบผู้ดูแลระบบใหม่อีกครั้ง' });
    }
    req.admin = activeTokens.get(token);
    next();
}

function toNullableDecimal(val) {
    if (val === undefined || val === null || String(val).trim() === '') return null;
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
}

// ==========================================
// 1. Public Search API (สำหรับหน้าเว็บหลัก)
// ==========================================
app.get('/api/search', async (req, res) => {
    try {
        const keyword = `%${(req.query.q || '').trim()}%`;
        const sql = `
            SELECT
                r.room_id, r.room_code, r.room_name, r.room_type,
                r.floor, r.room_position, r.direction_note, r.floor_plan_img,
                b.building_id, b.building_code, b.building_name, b.latitude, b.longitude,
                l.lecturer_id, l.lecturer_code, l.name AS lecturer_name
            FROM rooms r
            JOIN buildings b ON r.building_id = b.building_id
            LEFT JOIN lecturers l ON r.room_id = l.room_id
            WHERE r.room_code LIKE ?
               OR r.room_name LIKE ?
               OR b.building_code LIKE ?
               OR b.building_name LIKE ?
               OR l.name LIKE ?
               OR l.lecturer_code LIKE ?
            ORDER BY b.building_code, r.floor, r.room_code, l.name
        `;
        const [rows] = await db.query(sql, [keyword, keyword, keyword, keyword, keyword, keyword]);
        res.json(rows);
    } catch (error) {
        console.error('Search Error:', error);
        res.status(500).json({ error: 'เกิดข้อผิดพลาดในการดึงข้อมูล' });
    }
});

// ==========================================
// 2. Admin Authentication
// ==========================================
app.post('/api/admin/login', async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ success: false, message: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' });
    }

    try {
        const [rows] = await db.query('SELECT * FROM admins WHERE username = ?', [username]);

        if (rows.length === 0) {
            return res.status(401).json({ success: false, message: 'ไม่พบชื่อผู้ใช้นี้ในระบบ' });
        }

        const admin = rows[0];
        const isMatch = await bcrypt.compare(password, admin.password_hash);

        if (!isMatch) {
            return res.status(401).json({ success: false, message: 'รหัสผ่านไม่ถูกต้อง' });
        }

        const token = crypto.randomBytes(24).toString('hex');
        activeTokens.set(token, { id: admin.admin_id, name: admin.full_name, username: admin.username });

        res.json({
            success: true,
            message: 'เข้าสู่ระบบสำเร็จ',
            token,
            admin: { id: admin.admin_id, name: admin.full_name }
        });
    } catch (error) {
        console.error('Login Error:', error);
        res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดที่เซิร์ฟเวอร์' });
    }
});

app.post('/api/admin/logout', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (token) activeTokens.delete(token);
    res.json({ success: true });
});

// ==========================================
// 3. Admin CRUD: ตารางตึก (Buildings)
// ==========================================
app.get('/api/admin/buildings', requireAdmin, async (_req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM buildings ORDER BY building_id ASC');
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error('Get Buildings Error:', error);
        res.status(500).json({ success: false, message: 'ไม่สามารถดึงข้อมูลตึกได้' });
    }
});

app.post('/api/admin/buildings', requireAdmin, async (req, res) => {
    const { building_code, building_name, latitude, longitude } = req.body;
    if (!building_code || !building_name) {
        return res.status(400).json({ success: false, message: 'กรุณากรอกรหัสตึกและชื่อตึก' });
    }
    try {
        const [result] = await db.query(
            'INSERT INTO buildings (building_code, building_name, latitude, longitude) VALUES (?, ?, ?, ?)',
            [building_code.trim(), building_name.trim(), toNullableDecimal(latitude), toNullableDecimal(longitude)]
        );
        res.status(201).json({ success: true, message: 'เพิ่มข้อมูลตึกสำเร็จ', id: result.insertId });
    } catch (error) {
        console.error('Create Building Error:', error);
        res.status(500).json({ success: false, message: 'ไม่สามารถเพิ่มข้อมูลตึกได้' });
    }
});

app.put('/api/admin/buildings/:id', requireAdmin, async (req, res) => {
    const { building_code, building_name, latitude, longitude } = req.body;
    if (!building_code || !building_name) {
        return res.status(400).json({ success: false, message: 'กรุณากรอกรหัสตึกและชื่อตึก' });
    }
    try {
        await db.query(
            'UPDATE buildings SET building_code = ?, building_name = ?, latitude = ?, longitude = ? WHERE building_id = ?',
            [building_code.trim(), building_name.trim(), toNullableDecimal(latitude), toNullableDecimal(longitude), req.params.id]
        );
        res.json({ success: true, message: 'แก้ไขข้อมูลตึกสำเร็จ' });
    } catch (error) {
        console.error('Update Building Error:', error);
        res.status(500).json({ success: false, message: 'ไม่สามารถแก้ไขข้อมูลตึกได้' });
    }
});

app.delete('/api/admin/buildings/:id', requireAdmin, async (req, res) => {
    try {
        await db.query('DELETE FROM buildings WHERE building_id = ?', [req.params.id]);
        res.json({ success: true, message: 'ลบข้อมูลตึกสำเร็จ' });
    } catch (error) {
        if (error.code === 'ER_ROW_IS_REFERENCED_2') {
            return res.status(409).json({ success: false, message: 'ไม่สามารถลบได้ เนื่องจากมีห้องหรืออาจารย์ผูกอยู่กับตึกนี้' });
        }
        console.error('Delete Building Error:', error);
        res.status(500).json({ success: false, message: 'ไม่สามารถลบข้อมูลตึกได้' });
    }
});

// ==========================================
// 4. Admin CRUD: ตารางห้อง (Rooms)
// ==========================================
app.get('/api/admin/rooms', requireAdmin, async (_req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT r.*, b.building_code, b.building_name
            FROM rooms r
            JOIN buildings b ON r.building_id = b.building_id
            ORDER BY b.building_code, r.floor, r.room_code
        `);
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error('Get Rooms Error:', error);
        res.status(500).json({ success: false, message: 'ไม่สามารถดึงข้อมูลห้องได้' });
    }
});

app.post('/api/admin/rooms', requireAdmin, upload.single('floor_plan'), async (req, res) => {
    const { room_code, room_name, room_type, floor, room_position, direction_note, building_id } = req.body;
    if (!room_code || !room_name || !room_type || floor === undefined || !building_id) {
        return res.status(400).json({ success: false, message: 'กรุณากรอกข้อมูลห้องให้ครบถ้วน' });
    }
    const floorPlanImg = req.file ? `images/${req.file.filename}` : null;
    try {
        const [result] = await db.query(
            `INSERT INTO rooms (room_code, room_name, room_type, floor, room_position, direction_note, floor_plan_img, building_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                room_code.trim(),
                room_name.trim(),
                room_type,
                Number(floor),
                (room_position || '').trim(),
                (direction_note || '').trim(),
                floorPlanImg,
                Number(building_id)
            ]
        );
        res.status(201).json({ success: true, message: 'เพิ่มข้อมูลห้องสำเร็จ', id: result.insertId });
    } catch (error) {
        console.error('Create Room Error:', error);
        res.status(500).json({ success: false, message: 'ไม่สามารถเพิ่มข้อมูลห้องได้' });
    }
});

app.put('/api/admin/rooms/:id', requireAdmin, upload.single('floor_plan'), async (req, res) => {
    const { room_code, room_name, room_type, floor, room_position, direction_note, building_id, existing_floor_plan } = req.body;
    if (!room_code || !room_name || !room_type || floor === undefined || !building_id) {
        return res.status(400).json({ success: false, message: 'กรุณากรอกข้อมูลห้องให้ครบถ้วน' });
    }
    const floorPlanImg = req.file ? `images/${req.file.filename}` : (existing_floor_plan || null);
    try {
        await db.query(
            `UPDATE rooms
             SET room_code = ?, room_name = ?, room_type = ?, floor = ?, room_position = ?, direction_note = ?, floor_plan_img = ?, building_id = ?
             WHERE room_id = ?`,
            [
                room_code.trim(),
                room_name.trim(),
                room_type,
                Number(floor),
                (room_position || '').trim(),
                (direction_note || '').trim(),
                floorPlanImg,
                Number(building_id),
                req.params.id
            ]
        );
        res.json({ success: true, message: 'แก้ไขข้อมูลห้องสำเร็จ' });
    } catch (error) {
        console.error('Update Room Error:', error);
        res.status(500).json({ success: false, message: 'ไม่สามารถแก้ไขข้อมูลห้องได้' });
    }
});

app.delete('/api/admin/rooms/:id', requireAdmin, async (req, res) => {
    try {
        await db.query('DELETE FROM rooms WHERE room_id = ?', [req.params.id]);
        res.json({ success: true, message: 'ลบข้อมูลห้องสำเร็จ' });
    } catch (error) {
        if (error.code === 'ER_ROW_IS_REFERENCED_2') {
            return res.status(409).json({ success: false, message: 'ไม่สามารถลบได้ เนื่องจากมีอาจารย์ผูกอยู่กับห้องพักนี้' });
        }
        console.error('Delete Room Error:', error);
        res.status(500).json({ success: false, message: 'ไม่สามารถลบข้อมูลห้องได้' });
    }
});

// ==========================================
// 5. Admin CRUD: ตารางอาจารย์ (Lecturers)
// ==========================================
app.get('/api/admin/lecturers', requireAdmin, async (_req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT l.*, b.building_code, b.building_name, r.room_code, r.room_name
            FROM lecturers l
            JOIN buildings b ON l.building_id = b.building_id
            JOIN rooms r ON l.room_id = r.room_id
            ORDER BY l.lecturer_code, l.name
        `);
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error('Get Lecturers Error:', error);
        res.status(500).json({ success: false, message: 'ไม่สามารถดึงข้อมูลอาจารย์ได้' });
    }
});

app.post('/api/admin/lecturers', requireAdmin, async (req, res) => {
    const { lecturer_code, name, building_id, room_id } = req.body;
    if (!lecturer_code || !name || !building_id || !room_id) {
        return res.status(400).json({ success: false, message: 'กรุณากรอกข้อมูลอาจารย์ให้ครบถ้วน' });
    }
    try {
        const [result] = await db.query(
            'INSERT INTO lecturers (lecturer_code, name, building_id, room_id) VALUES (?, ?, ?, ?)',
            [lecturer_code.trim(), name.trim(), Number(building_id), Number(room_id)]
        );
        res.status(201).json({ success: true, message: 'เพิ่มข้อมูลอาจารย์สำเร็จ', id: result.insertId });
    } catch (error) {
        console.error('Create Lecturer Error:', error);
        res.status(500).json({ success: false, message: 'ไม่สามารถเพิ่มข้อมูลอาจารย์ได้' });
    }
});

app.put('/api/admin/lecturers/:id', requireAdmin, async (req, res) => {
    const { lecturer_code, name, building_id, room_id } = req.body;
    if (!lecturer_code || !name || !building_id || !room_id) {
        return res.status(400).json({ success: false, message: 'กรุณากรอกข้อมูลอาจารย์ให้ครบถ้วน' });
    }
    try {
        await db.query(
            'UPDATE lecturers SET lecturer_code = ?, name = ?, building_id = ?, room_id = ? WHERE lecturer_id = ?',
            [lecturer_code.trim(), name.trim(), Number(building_id), Number(room_id), req.params.id]
        );
        res.json({ success: true, message: 'แก้ไขข้อมูลอาจารย์สำเร็จ' });
    } catch (error) {
        console.error('Update Lecturer Error:', error);
        res.status(500).json({ success: false, message: 'ไม่สามารถแก้ไขข้อมูลอาจารย์ได้' });
    }
});

app.delete('/api/admin/lecturers/:id', requireAdmin, async (req, res) => {
    try {
        await db.query('DELETE FROM lecturers WHERE lecturer_id = ?', [req.params.id]);
        res.json({ success: true, message: 'ลบข้อมูลอาจารย์สำเร็จ' });
    } catch (error) {
        console.error('Delete Lecturer Error:', error);
        res.status(500).json({ success: false, message: 'ไม่สามารถลบข้อมูลอาจารย์ได้' });
    }
});

// Error handler (e.g., multer file filter/size errors)
app.use((err, _req, res, _next) => {
    if (err) {
        return res.status(400).json({ success: false, message: err.message || 'เกิดข้อผิดพลาดในการอัปโหลดไฟล์' });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running at http://localhost:${PORT}`);
});
