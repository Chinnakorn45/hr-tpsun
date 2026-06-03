const express = require('express');
const session = require('express-session');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
const PORT = 3000;
const DB_PATH = path.join(__dirname, '..', 'hr.db');

// 1. ตั้งค่า CORS ให้ยอมรับคำขอจาก Live Server (พอร์ต 5500) ของคุณ
app.use(cors({
    origin: 'http://127.0.0.1:5500', // หน้าเว็บของคุณรันบนนี้
    credentials: true                // ยอมรับการส่ง cookie / credentials
}));

// 2. ตั้งค่าให้ Server อ่านข้อมูลแบบ JSON ที่ส่งมาจาก fetch ได้
app.use(express.json());

// 3. ตั้งค่า session ง่าย ๆ ให้ login เก็บสถานะไว้
app.use(session({
    secret: 'sunsolar-hr-secret-2026',
    resave: false,
    saveUninitialized: false,
    cookie: {
        maxAge: 12 * 60 * 60 * 1000,
        sameSite: 'lax'
    }
}));

function queryOne(sql, params = []) {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, err => {
            if (err) return reject(err);
            db.get(sql, params, (err, row) => {
                db.close();
                if (err) return reject(err);
                resolve(row);
            });
        });
    });
}

// --- สร้าง API รองรับฟังก์ชันในหน้าเว็บของคุณ ---

// API สำหรับตรวจสอบข้อมูลผู้ใช้ (ด่านแรกที่หน้าเว็บคุณเรียกหาตอนเปิดหน้า)
app.get('/api/me', (req, res) => {
    if (req.session && req.session.user) {
        return res.json({
            logged_in: true,
            id: req.session.user.id,
            name: req.session.user.name,
            role: req.session.user.role
        });
    }

    res.json({
        logged_in: false,
        message: 'Please login first'
    });
});

// API สำหรับระบบล็อกอิน (เวลากดปุ่ม Login)
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    console.log(`มีการพยายามเข้าสู่ระบบด้วย: ${username}`);

    try {
        const user = await queryOne(
            'SELECT id, full_name, role FROM employees WHERE username = ? AND password = ?',
            [username, password]
        );

        if (!user) {
            return res.status(401).json({
                status: 'failed',
                message: 'Username หรือ Password ไม่ถูกต้อง'
            });
        }

        req.session.user = {
            id: user.id,
            name: user.full_name,
            role: user.role || 'employee'
        };

        res.json({
            status: 'success',
            message: 'เข้าสู่ระบบสำเร็จ!',
            user: req.session.user
        });
    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({
            status: 'failed',
            message: 'เกิดข้อผิดพลาดภายในระบบ'
        });
    }
});

app.post('/api/logout', (req, res) => {
    if (req.session) {
        req.session.destroy(() => {
            res.json({ status: 'success' });
        });
    } else {
        res.json({ status: 'success' });
    }
});

// สั่งให้ Server เริ่มทำงานที่พอร์ต 3000
app.listen(PORT, () => {
    console.log(`🚀 Server หลังบ้านรันสำเร็จแล้วที่ http://localhost:${PORT}`);
});