import sqlite3
conn = sqlite3.connect('hr.db')
print(conn.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='salary_records'").fetchone()[0])
