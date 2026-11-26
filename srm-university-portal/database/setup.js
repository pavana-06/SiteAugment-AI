const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const dbName = process.env.DB_NAME || 'srm_university_ap';
const config = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  multipleStatements: true
};

async function insertOne(connection, sql, values) {
  const [result] = await connection.execute(sql, values);
  return result.insertId;
}

async function setup() {
  const connection = await mysql.createConnection(config);
  await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await connection.changeUser({ database: dbName });
  await connection.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

  const [[{ count }]] = await connection.query('SELECT COUNT(*) AS count FROM users');
  if (count > 0) {
    console.log('Database schema is ready. Existing data was left unchanged.');
    await connection.end();
    return;
  }

  const departments = [
    ['Computer Science and Engineering', 'CSE', 'Building intelligent systems for society.'],
    ['Electrical and Electronics Engineering', 'EEE', 'Powering the next generation of technology.'],
    ['Mechanical Engineering', 'ME', 'Designing, making and improving the physical world.'],
    ['Civil Engineering', 'CE', 'Shaping resilient, sustainable infrastructure.'],
    ['Liberal Arts and Basic Sciences', 'LABS', 'A strong interdisciplinary foundation.']
  ];
  for (const department of departments) {
    await connection.execute('INSERT INTO departments (name, short_name, description) VALUES (?, ?, ?)', department);
  }
  const [departmentRows] = await connection.query('SELECT id, short_name FROM departments');
  const departmentId = Object.fromEntries(departmentRows.map((row) => [row.short_name, row.id]));

  const programs = [
    [departmentId.CSE, 'B.Tech. Computer Science and Engineering', 'Undergraduate', '4 years', 240, 'A future-focused programme in computing, AI and software engineering.'],
    [departmentId.EEE, 'B.Tech. Electrical and Electronics Engineering', 'Undergraduate', '4 years', 120, 'Learn to design systems from chips to smart grids.'],
    [departmentId.ME, 'B.Tech. Mechanical Engineering', 'Undergraduate', '4 years', 90, 'Explore design, manufacturing and robotics.'],
    [departmentId.CE, 'B.Tech. Civil Engineering', 'Undergraduate', '4 years', 90, 'Build sustainable infrastructure and cities.'],
    [departmentId.CSE, 'M.Tech. Artificial Intelligence', 'Postgraduate', '2 years', 30, 'Advanced study in machine learning and intelligent applications.'],
    [departmentId.LABS, 'Ph.D. Programmes', 'Doctoral', '3–5 years', 60, 'Research across engineering, sciences and liberal arts.']
  ];
  for (const program of programs) {
    await connection.execute('INSERT INTO programs (department_id, name, level, duration, seats, description) VALUES (?, ?, ?, ?, ?, ?)', program);
  }

  const courses = [
    [departmentId.CSE, 'CSE201', 'Data Structures and Algorithms', 4, 3, 'Foundations of efficient problem solving.'],
    [departmentId.CSE, 'CSE203', 'Database Management Systems', 3, 3, 'Design and query relational data systems.'],
    [departmentId.CSE, 'CSE205', 'Web Technologies', 3, 3, 'Build accessible web applications.'],
    [departmentId.CSE, 'MAT201', 'Discrete Mathematics', 3, 3, 'Mathematical structures for computing.'],
    [departmentId.EEE, 'EEE201', 'Network Theory', 3, 3, 'Circuit analysis and electrical networks.'],
    [departmentId.ME, 'ME201', 'Engineering Mechanics', 3, 3, 'Statics and dynamics for engineering systems.']
  ];
  for (const course of courses) {
    await connection.execute('INSERT INTO courses (department_id, code, title, credits, semester, description) VALUES (?, ?, ?, ?, ?, ?)', course);
  }
  const [courseRows] = await connection.query('SELECT id, code FROM courses');
  const courseId = Object.fromEntries(courseRows.map((row) => [row.code, row.id]));

  const faculty = [
    [departmentId.CSE, 'Dr. Ananya Rao', 'Professor & Head, CSE', 'Artificial Intelligence and Machine Learning', 'ananya.rao@srm.edu.in', '+91 863 234 3000', 'A-412'],
    [departmentId.CSE, 'Dr. Karthik Varma', 'Associate Professor', 'Data Science and Distributed Systems', 'karthik.varma@srm.edu.in', '+91 863 234 3018', 'A-416'],
    [departmentId.EEE, 'Dr. Meera Nair', 'Associate Professor', 'Power Electronics and Smart Grids', 'meera.nair@srm.edu.in', '+91 863 234 3024', 'B-214'],
    [departmentId.ME, 'Dr. Arjun Iyer', 'Assistant Professor', 'Robotics and Advanced Manufacturing', 'arjun.iyer@srm.edu.in', '+91 863 234 3050', 'C-108']
  ];
  for (const person of faculty) {
    await connection.execute('INSERT INTO faculty (department_id, name, designation, specialization, email, phone, office) VALUES (?, ?, ?, ?, ?, ?, ?)', person);
  }

  const password = await bcrypt.hash('Welcome@2026', 12);
  const adminId = await insertOne(connection, 'INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)', ['Portal Administrator', 'admin@srm.edu.in', password, 'admin']);
  const officialId = await insertOne(connection, 'INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)', ['Office of Academic Affairs', 'academics@srm.edu.in', password, 'official']);
  const studentId = await insertOne(connection, 'INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)', ['Aarav Sharma', 'aarav.sharma@srm.edu.in', password, 'student']);
  await connection.execute('INSERT INTO student_profiles (user_id, registration_number, department_id, program, semester, phone) VALUES (?, ?, ?, ?, ?, ?)', [studentId, 'AP2024CSE0187', departmentId.CSE, 'B.Tech. Computer Science and Engineering', 3, '+91 98765 43210']);

  const notices = [
    ['End-semester examination schedule published', 'The provisional end-semester examination timetable is now available. Students should review it carefully and report clashes through their department office.', 'Examination', true],
    ['Innovation Lab open house', 'Visit the Innovation Lab on Friday to explore student-built robotics, AI and sustainability projects.', 'Campus', false],
    ['Course registration window opens Monday', 'Semester course registration will remain open from 9:00 AM Monday to 5:00 PM Friday.', 'Academic', true]
  ];
  for (const notice of notices) {
    await connection.execute('INSERT INTO notices (title, body, category, is_pinned, published_by) VALUES (?, ?, ?, ?, ?)', [...notice, officialId]);
  }
  const now = new Date();
  const addDays = (days, hour) => { const date = new Date(now); date.setDate(date.getDate() + days); date.setHours(hour, 0, 0, 0); return date; };
  const events = [
    ['TechVista 2026', 'A two-day celebration of technology, design and student innovation.', 'Central Quadrangle', addDays(8, 10), addDays(9, 17)],
    ['Research Colloquium', 'Faculty and doctoral scholars share emerging research directions.', 'Senate Hall', addDays(15, 14), addDays(15, 17)],
    ['Freshers Club Fair', 'Meet student clubs, teams and communities across campus.', 'Student Activity Centre', addDays(21, 16), addDays(21, 19)]
  ];
  for (const event of events) {
    await connection.execute('INSERT INTO events (title, description, location, starts_at, ends_at, published_by) VALUES (?, ?, ?, ?, ?, ?)', [...event, officialId]);
  }
  const slots = [
    [studentId, courseId.CSE201, 'Monday', '09:00:00', '10:00:00', 'A-201'],
    [studentId, courseId.CSE203, 'Monday', '11:00:00', '12:00:00', 'A-204'],
    [studentId, courseId.MAT201, 'Tuesday', '09:00:00', '10:00:00', 'B-103'],
    [studentId, courseId.CSE205, 'Wednesday', '14:00:00', '15:00:00', 'Innovation Studio'],
    [studentId, courseId.CSE201, 'Thursday', '10:00:00', '11:00:00', 'A-201']
  ];
  for (const slot of slots) await connection.execute('INSERT INTO timetable_entries (student_id, course_id, weekday, start_time, end_time, room) VALUES (?, ?, ?, ?, ?, ?)', slot);
  const attendance = [[courseId.CSE201, 32, 29], [courseId.CSE203, 30, 26], [courseId.CSE205, 27, 25], [courseId.MAT201, 34, 29]];
  for (const [course, held, attended] of attendance) await connection.execute('INSERT INTO attendance_records (student_id, course_id, classes_held, classes_attended) VALUES (?, ?, ?, ?)', [studentId, course, held, attended]);
  const grades = [[courseId.CSE201, 'Mid-semester', 'A', 88], [courseId.CSE203, 'Mid-semester', 'A-', 83], [courseId.CSE205, 'Mid-semester', 'A', 91], [courseId.MAT201, 'Mid-semester', 'B+', 79]];
  for (const [course, assessment, grade, score] of grades) await connection.execute('INSERT INTO grade_records (student_id, course_id, assessment, grade, score) VALUES (?, ?, ?, ?, ?)', [studentId, course, assessment, grade, score]);
  await connection.execute('INSERT INTO fee_invoices (student_id, invoice_number, description, amount, due_date, status) VALUES (?, ?, ?, ?, ?, ?)', [studentId, 'AP-2026-SEM3', 'Semester 3 tuition fee', 125000, '2026-08-10', 'Due']);
  const materials = [[courseId.CSE201, 'Unit 3: Trees and Graphs', 'Notes', '#'], [courseId.CSE203, 'Normalization practice set', 'Assignment', '#'], [courseId.CSE205, 'Accessibility on the web', 'Reading', '#']];
  for (const [course, title, type, url] of materials) await connection.execute('INSERT INTO course_materials (course_id, title, material_type, url, uploaded_by) VALUES (?, ?, ?, ?, ?)', [course, title, type, url, officialId]);
  console.log('Database created and seeded successfully.');
  console.log('Demo student: aarav.sharma@srm.edu.in / Welcome@2026');
  console.log('Demo official: academics@srm.edu.in / Welcome@2026');
  console.log('Demo admin: admin@srm.edu.in / Welcome@2026');
  await connection.end();
}

setup().catch((error) => {
  console.error('Database setup failed:', error.message);
  process.exit(1);
});
