import sqlite3

def update_user_roles():
    # เชื่อมต่อกับฐานข้อมูล
    conn = sqlite3.connect('hr.db')
    cursor = conn.cursor()

    try:
        # 1. กำหนดให้ gta84110 เป็น admin (ค้นหาจาก username)
        cursor.execute("UPDATE employees SET role='admin' WHERE username='gta84110'")
        print(f"อัปเดต gta84110 เป็น admin: สำเร็จ {cursor.rowcount} รายการ")

        # 2. กำหนดให้ ไอซ์ ปาณิสรา หมานเหตุ เป็น admin (ค้นหาจากชื่อเต็ม หรือ username)
        cursor.execute("UPDATE employees SET role='admin' WHERE full_name LIKE '%ไอซ์ ปาณิสรา หมานเหตุ%' OR username='ไอซ์ ปาณิสรา หมานเหตุ'")
        print(f"อัปเดต ไอซ์ ปาณิสรา หมานเหตุ เป็น admin: สำเร็จ {cursor.rowcount} รายการ")

        # 3. กำหนดให้ เจเจ เป็น hr (ค้นหาจากชื่อเต็ม หรือ username)
        cursor.execute("UPDATE employees SET role='hr' WHERE full_name LIKE '%เจเจ%' OR username='เจเจ'")
        print(f"อัปเดต เจเจ เป็น hr: สำเร็จ {cursor.rowcount} รายการ")

        # บันทึกการเปลี่ยนแปลง
        conn.commit()
        print("✅ อัปเดตสิทธิ์การใช้งานลงฐานข้อมูลเรียบร้อยแล้ว!")
        
    except Exception as e:
        print(f"❌ เกิดข้อผิดพลาด: {e}")
    finally:
        conn.close()

if __name__ == '__main__':
    update_user_roles()