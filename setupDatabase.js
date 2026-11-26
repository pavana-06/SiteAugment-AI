const fs = require('fs');
const mysql = require('mysql2/promise');
require('dotenv').config();

const DB_NAME = process.env.DB_NAME || 'complaint_management';

async function columnExists(connection, tableName, columnName) {
  const [rows] = await connection.query(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [DB_NAME, tableName, columnName]
  );

  return rows.length > 0;
}

async function main() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true
  });

  const schemaSql = fs.readFileSync('schema.sql', 'utf8');
  await connection.query(schemaSql);
  await connection.query(`USE ${DB_NAME}`);

  const hasDepartmentId = await columnExists(connection, 'complaints', 'department_id');
  if (!hasDepartmentId) {
    await connection.query('ALTER TABLE complaints ADD COLUMN department_id INT NULL AFTER user_id');
  }

  const hasStatusId = await columnExists(connection, 'complaints', 'status_id');
  if (!hasStatusId) {
    await connection.query('ALTER TABLE complaints ADD COLUMN status_id INT NOT NULL DEFAULT 1 AFTER department_id');
  }

  const hasOldStatus = await columnExists(connection, 'complaints', 'status');
  if (hasOldStatus) {
    await connection.query(`
      UPDATE complaints
      SET status_id = CASE
        WHEN status = 'Resolved' THEN 2
        ELSE 1
      END
    `);
  }

  await connection.query(`
    INSERT INTO staff (id, name, email, password, department_id) VALUES
    (1, 'Computer Science Staff', 'cs.staff@example.com', '$2b$10$2Mwc530JMY8pIYQVMJMb3eW/EOFy9VlwLO4hRL783Oco3FOTWH5DO', 1),
    (2, 'Electrical Staff', 'electrical.staff@example.com', '$2b$10$GxkPsVnCezXmC87YcXzpgeUZQUVZA8w5J9upi7/Os0YgZfdSAESqS', 2),
    (3, 'Civil Staff', 'civil.staff@example.com', '$2b$10$LYVQfhEzdwI.oB1mrcn.AOISN/ACExhA.K2ZLM3deDC3ce.TaeyaS', 3),
    (4, 'Administration Staff', 'admin.staff@example.com', '$2b$10$lYCrd.ZdP4kgseSXAr7YzuxoLhGa06Q8Q4CYBotLNd5UHQS8xjXfi', 4)
    ON DUPLICATE KEY UPDATE
      name = VALUES(name),
      email = VALUES(email),
      password = VALUES(password),
      department_id = VALUES(department_id)
  `);

  await connection.end();
  console.log('Database setup completed successfully.');
}

main().catch((error) => {
  console.error(error.code || 'ERROR', error.sqlMessage || error.message);
  process.exit(1);
});
