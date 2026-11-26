const crypto = require('crypto');
const path = require('path');
const express = require('express');
const bcrypt = require('bcrypt');
const mysql = require('mysql2/promise');
require('dotenv').config();

const app = express();
const port = Number(process.env.PORT || 4000);
const authSecret = process.env.AUTH_SECRET || 'change-this-development-secret-before-deployment';
const officialInviteCode = process.env.OFFICIAL_INVITE_CODE || 'SRM-AP-OFFICIAL-2026';
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'srm_university_ap',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const publicUserFields = 'id, full_name AS fullName, email, role, is_active AS isActive, created_at AS createdAt';

function text(value, max = 1000) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function safeEmail(value) {
  const email = text(value, 190).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

function parseCookies(header = '') {
  return header.split(';').reduce((cookies, part) => {
    const index = part.indexOf('=');
    if (index > -1) cookies[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1));
    return cookies;
  }, {});
}

function signSession(user) {
  const payload = Buffer.from(JSON.stringify({ id: user.id, role: user.role, exp: Date.now() + 1000 * 60 * 60 * 12 })).toString('base64url');
  const signature = crypto.createHmac('sha256', authSecret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function readSession(token) {
  if (!token || !token.includes('.')) return null;
  const [payload, signature] = token.split('.');
  const expected = crypto.createHmac('sha256', authSecret).update(payload).digest('base64url');
  if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return session.exp > Date.now() && Number.isInteger(session.id) ? session : null;
  } catch {
    return null;
  }
}

function sessionCookie(token = '', maxAge = 0) {
  const parts = [`srm_session=${encodeURIComponent(token)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (process.env.NODE_ENV === 'production') parts.push('Secure');
  if (maxAge) parts.push(`Max-Age=${maxAge}`);
  else parts.push('Max-Age=0');
  return parts.join('; ');
}

async function authenticate(req, res, next) {
  const session = readSession(parseCookies(req.headers.cookie).srm_session);
  if (!session) return res.status(401).json({ message: 'Please sign in to continue.' });
  try {
    const [rows] = await pool.execute(`SELECT ${publicUserFields} FROM users WHERE id = ?`, [session.id]);
    if (!rows[0] || !rows[0].isActive) return res.status(401).json({ message: 'This account is unavailable.' });
    req.user = rows[0];
    next();
  } catch (error) {
    next(error);
  }
}

function allowRoles(...roles) {
  return (req, res, next) => roles.includes(req.user.role)
    ? next()
    : res.status(403).json({ message: 'You do not have permission for this action.' });
}

function databaseError(res, error, message = 'Unable to complete this request.') {
  console.error(error);
  if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'That record already exists.' });
  return res.status(500).json({ message });
}

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'database unavailable' });
  }
});

app.post('/api/auth/register', async (req, res) => {
  const fullName = text(req.body.fullName, 150);
  const email = safeEmail(req.body.email);
  const password = String(req.body.password || '');
  const role = req.body.role === 'official' ? 'official' : 'student';
  const program = text(req.body.program, 150);
  const registrationNumber = text(req.body.registrationNumber, 50).toUpperCase();
  if (fullName.length < 2 || !email || password.length < 8) {
    return res.status(400).json({ message: 'Enter a name, valid email, and password of at least 8 characters.' });
  }
  if (role === 'official' && text(req.body.officialCode, 100) !== officialInviteCode) {
    return res.status(403).json({ message: 'A valid official onboarding code is required.' });
  }
  if (role === 'student' && (!program || !registrationNumber)) {
    return res.status(400).json({ message: 'Programme and registration number are required for student accounts.' });
  }
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const [result] = await pool.execute('INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)', [fullName, email, passwordHash, role]);
    if (role === 'student') {
      const [[selectedProgram]] = await pool.execute('SELECT department_id AS departmentId FROM programs WHERE name = ? LIMIT 1', [program]);
      await pool.execute('INSERT INTO student_profiles (user_id, registration_number, department_id, program, semester) VALUES (?, ?, ?, ?, ?)', [result.insertId, registrationNumber, selectedProgram ? selectedProgram.departmentId : null, program, 1]);
    }
    const user = { id: result.insertId, fullName, email, role, isActive: true };
    res.setHeader('Set-Cookie', sessionCookie(signSession(user), 60 * 60 * 12));
    res.status(201).json({ message: 'Your SRM account has been created.', user });
  } catch (error) {
    databaseError(res, error, 'Unable to create this account.');
  }
});

app.post('/api/auth/login', async (req, res) => {
  const email = safeEmail(req.body.email);
  const password = String(req.body.password || '');
  if (!email || !password) return res.status(400).json({ message: 'Enter your email and password.' });
  try {
    const [rows] = await pool.execute('SELECT id, full_name AS fullName, email, password_hash, role, is_active AS isActive FROM users WHERE email = ?', [email]);
    const user = rows[0];
    if (!user || !user.isActive || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ message: 'Email or password is incorrect.' });
    }
    delete user.password_hash;
    res.setHeader('Set-Cookie', sessionCookie(signSession(user), 60 * 60 * 12));
    res.json({ message: 'Welcome back to SRM University–AP.', user });
  } catch (error) {
    databaseError(res, error, 'Unable to sign in.');
  }
});

app.post('/api/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', sessionCookie());
  res.json({ message: 'You have been signed out.' });
});

app.get('/api/auth/me', authenticate, async (req, res) => {
  let profile = null;
  if (req.user.role === 'student') {
    const [rows] = await pool.execute(
      `SELECT sp.registration_number AS registrationNumber, sp.program, sp.semester, d.name AS department
       FROM student_profiles sp LEFT JOIN departments d ON d.id = sp.department_id WHERE sp.user_id = ?`,
      [req.user.id]
    );
    profile = rows[0] || null;
  }
  res.json({ user: req.user, profile });
});

app.get('/api/departments', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, name, short_name AS shortName, description FROM departments ORDER BY name');
    res.json(rows);
  } catch (error) { databaseError(res, error); }
});

app.get('/api/programs', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.id, p.name, p.level, p.duration, p.seats, p.description, d.name AS department
       FROM programs p LEFT JOIN departments d ON d.id = p.department_id ORDER BY FIELD(p.level, 'Undergraduate', 'Postgraduate', 'Doctoral'), p.name`
    );
    res.json(rows);
  } catch (error) { databaseError(res, error); }
});

app.get('/api/courses', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.id, c.code, c.title, c.credits, c.semester, c.description, d.name AS department
       FROM courses c LEFT JOIN departments d ON d.id = c.department_id ORDER BY c.code`
    );
    res.json(rows);
  } catch (error) { databaseError(res, error); }
});

app.get('/api/faculty', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT f.id, f.name, f.designation, f.specialization, f.email, f.phone, f.office, f.photo_url AS photoUrl, d.name AS department
       FROM faculty f LEFT JOIN departments d ON d.id = f.department_id ORDER BY d.name, f.name`
    );
    res.json(rows);
  } catch (error) { databaseError(res, error); }
});

app.get('/api/notices', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT n.id, n.title, n.body, n.category, n.is_pinned AS isPinned, n.published_at AS publishedAt, u.full_name AS author
       FROM notices n LEFT JOIN users u ON u.id = n.published_by ORDER BY n.is_pinned DESC, n.published_at DESC LIMIT 24`
    );
    res.json(rows);
  } catch (error) { databaseError(res, error); }
});

app.get('/api/events', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, title, description, location, starts_at AS startsAt, ends_at AS endsAt, registration_url AS registrationUrl FROM events WHERE ends_at >= NOW() OR starts_at >= NOW() ORDER BY starts_at ASC LIMIT 24');
    res.json(rows);
  } catch (error) { databaseError(res, error); }
});

app.post('/api/applications', async (req, res) => {
  const fullName = text(req.body.fullName, 150);
  const email = safeEmail(req.body.email);
  const phone = text(req.body.phone, 30);
  const programId = Number(req.body.programId);
  const qualification = text(req.body.qualification, 200);
  const statement = text(req.body.statement, 3000);
  const score = req.body.score === '' || req.body.score === undefined ? null : Number(req.body.score);
  if (fullName.length < 2 || !email || phone.length < 8 || !Number.isInteger(programId) || !qualification) {
    return res.status(400).json({ message: 'Please complete all required application fields.' });
  }
  if (score !== null && (!Number.isFinite(score) || score < 0 || score > 100)) return res.status(400).json({ message: 'Score must be between 0 and 100.' });
  try {
    const applicationNumber = `SRMAP${new Date().getFullYear()}${String(Date.now()).slice(-7)}`;
    await pool.execute(
      'INSERT INTO applications (application_number, full_name, email, phone, program_id, previous_qualification, score, statement_of_purpose) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [applicationNumber, fullName, email, phone, programId, qualification, score, statement]
    );
    res.status(201).json({ message: 'Application submitted successfully.', applicationNumber });
  } catch (error) { databaseError(res, error, 'Unable to submit the application.'); }
});

app.get('/api/student/dashboard', authenticate, allowRoles('student'), async (req, res) => {
  try {
    const studentId = req.user.id;
    const [[profile]] = await pool.execute(
      `SELECT sp.registration_number AS registrationNumber, sp.program, sp.semester, d.name AS department
       FROM student_profiles sp LEFT JOIN departments d ON d.id = sp.department_id WHERE sp.user_id = ?`, [studentId]
    );
    const [timetable] = await pool.execute(
      `SELECT t.id, t.weekday, TIME_FORMAT(t.start_time, '%h:%i %p') AS startTime, TIME_FORMAT(t.end_time, '%h:%i %p') AS endTime, t.room, c.code, c.title
       FROM timetable_entries t JOIN courses c ON c.id = t.course_id WHERE t.student_id = ?
       ORDER BY FIELD(t.weekday, 'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'), t.start_time`, [studentId]
    );
    const [attendance] = await pool.execute(
      `SELECT c.code, c.title, a.classes_held AS classesHeld, a.classes_attended AS classesAttended,
       ROUND((a.classes_attended / NULLIF(a.classes_held, 0)) * 100, 1) AS percentage
       FROM attendance_records a JOIN courses c ON c.id = a.course_id WHERE a.student_id = ? ORDER BY c.code`, [studentId]
    );
    const [grades] = await pool.execute(
      `SELECT c.code, c.title, g.assessment, g.grade, g.score FROM grade_records g JOIN courses c ON c.id = g.course_id WHERE g.student_id = ? ORDER BY c.code`, [studentId]
    );
    const [fees] = await pool.execute('SELECT invoice_number AS invoiceNumber, description, amount, due_date AS dueDate, status FROM fee_invoices WHERE student_id = ? ORDER BY due_date DESC', [studentId]);
    const [materials] = await pool.execute(
      `SELECT m.id, m.title, m.material_type AS materialType, m.url, c.code, c.title AS courseTitle FROM course_materials m JOIN courses c ON c.id = m.course_id
       JOIN timetable_entries t ON t.course_id = c.id WHERE t.student_id = ? GROUP BY m.id ORDER BY m.uploaded_at DESC`, [studentId]
    );
    const [notices] = await pool.query('SELECT id, title, category, is_pinned AS isPinned, published_at AS publishedAt FROM notices ORDER BY is_pinned DESC, published_at DESC LIMIT 5');
    const overallAttendance = attendance.length ? Math.round(attendance.reduce((total, item) => total + Number(item.percentage || 0), 0) / attendance.length) : 0;
    res.json({ profile, timetable, attendance, grades, fees, materials, notices, summary: { overallAttendance, courses: attendance.length, dueFees: fees.filter((fee) => fee.status !== 'Paid').reduce((total, fee) => total + Number(fee.amount), 0) } });
  } catch (error) { databaseError(res, error, 'Unable to load the student portal.'); }
});

app.get('/api/official/dashboard', authenticate, allowRoles('official', 'admin'), async (req, res) => {
  try {
    const [[students]] = await pool.query("SELECT COUNT(*) AS count FROM users WHERE role = 'student'");
    const [[applications]] = await pool.query("SELECT COUNT(*) AS count FROM applications WHERE status IN ('Submitted', 'Under review')");
    const [[faculty]] = await pool.query('SELECT COUNT(*) AS count FROM faculty');
    const [recentApplications] = await pool.query(
      `SELECT a.id, a.application_number AS applicationNumber, a.full_name AS fullName, a.email, a.status, a.applied_at AS appliedAt, p.name AS program
       FROM applications a LEFT JOIN programs p ON p.id = a.program_id ORDER BY a.applied_at DESC LIMIT 8`
    );
    const [recentNotices] = await pool.query('SELECT id, title, category, published_at AS publishedAt FROM notices ORDER BY published_at DESC LIMIT 6');
    res.json({ summary: { students: students.count, applications: applications.count, faculty: faculty.count }, recentApplications, recentNotices });
  } catch (error) { databaseError(res, error, 'Unable to load the official dashboard.'); }
});

app.get('/api/applications', authenticate, allowRoles('official', 'admin'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT a.id, a.application_number AS applicationNumber, a.full_name AS fullName, a.email, a.phone, a.previous_qualification AS qualification, a.score, a.status, a.applied_at AS appliedAt, p.name AS program
       FROM applications a LEFT JOIN programs p ON p.id = a.program_id ORDER BY a.applied_at DESC LIMIT 100`
    );
    res.json(rows);
  } catch (error) { databaseError(res, error); }
});

app.patch('/api/applications/:id', authenticate, allowRoles('official', 'admin'), async (req, res) => {
  const status = text(req.body.status, 40);
  const allowed = ['Submitted', 'Under review', 'Offer made', 'Waitlisted', 'Closed'];
  if (!allowed.includes(status)) return res.status(400).json({ message: 'Invalid application status.' });
  try {
    const [result] = await pool.execute('UPDATE applications SET status = ?, reviewed_by = ? WHERE id = ?', [status, req.user.id, Number(req.params.id)]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Application not found.' });
    res.json({ message: 'Application updated.' });
  } catch (error) { databaseError(res, error); }
});

app.get('/api/students', authenticate, allowRoles('official', 'admin'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.full_name AS fullName, u.email, u.is_active AS isActive, sp.registration_number AS registrationNumber, sp.program, sp.semester, d.name AS department
       FROM users u JOIN student_profiles sp ON sp.user_id = u.id LEFT JOIN departments d ON d.id = sp.department_id WHERE u.role = 'student' ORDER BY u.full_name LIMIT 200`
    );
    res.json(rows);
  } catch (error) { databaseError(res, error); }
});

app.patch('/api/students/:id', authenticate, allowRoles('official', 'admin'), async (req, res) => {
  const semester = Number(req.body.semester);
  const isActive = req.body.isActive;
  if (!Number.isInteger(semester) || semester < 1 || semester > 12 || typeof isActive !== 'boolean') return res.status(400).json({ message: 'Enter a valid semester and account status.' });
  try {
    await pool.execute('UPDATE student_profiles SET semester = ? WHERE user_id = ?', [semester, Number(req.params.id)]);
    const [result] = await pool.execute('UPDATE users SET is_active = ? WHERE id = ? AND role = ?', [isActive, Number(req.params.id), 'student']);
    if (!result.affectedRows) return res.status(404).json({ message: 'Student not found.' });
    res.json({ message: 'Student record updated.' });
  } catch (error) { databaseError(res, error); }
});

app.post('/api/notices', authenticate, allowRoles('official', 'admin'), async (req, res) => {
  const title = text(req.body.title, 220);
  const body = text(req.body.body, 4000);
  const category = text(req.body.category, 30);
  const allowed = ['Academic', 'Examination', 'Campus', 'Urgent', 'General'];
  if (!title || !body || !allowed.includes(category)) return res.status(400).json({ message: 'Provide a title, details, and valid category.' });
  try {
    await pool.execute('INSERT INTO notices (title, body, category, is_pinned, published_by) VALUES (?, ?, ?, ?, ?)', [title, body, category, Boolean(req.body.isPinned), req.user.id]);
    res.status(201).json({ message: 'Notice published.' });
  } catch (error) { databaseError(res, error); }
});

app.post('/api/events', authenticate, allowRoles('official', 'admin'), async (req, res) => {
  const title = text(req.body.title, 220);
  const description = text(req.body.description, 4000);
  const location = text(req.body.location, 180);
  const startsAt = new Date(req.body.startsAt);
  const endsAt = req.body.endsAt ? new Date(req.body.endsAt) : null;
  if (!title || !description || !location || Number.isNaN(startsAt.getTime()) || (endsAt && Number.isNaN(endsAt.getTime()))) return res.status(400).json({ message: 'Provide the event title, details, location and valid dates.' });
  try {
    await pool.execute('INSERT INTO events (title, description, location, starts_at, ends_at, registration_url, published_by) VALUES (?, ?, ?, ?, ?, ?, ?)', [title, description, location, startsAt, endsAt, text(req.body.registrationUrl, 500) || null, req.user.id]);
    res.status(201).json({ message: 'Event published.' });
  } catch (error) { databaseError(res, error); }
});

app.post('/api/faculty', authenticate, allowRoles('official', 'admin'), async (req, res) => {
  const name = text(req.body.name, 150);
  const designation = text(req.body.designation, 150);
  const specialization = text(req.body.specialization, 220);
  const email = safeEmail(req.body.email);
  const departmentId = Number(req.body.departmentId);
  if (!name || !designation || !email || !Number.isInteger(departmentId)) return res.status(400).json({ message: 'Name, designation, department and email are required.' });
  try {
    await pool.execute('INSERT INTO faculty (department_id, name, designation, specialization, email, phone, office, photo_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [departmentId, name, designation, specialization || null, email, text(req.body.phone, 30) || null, text(req.body.office, 100) || null, text(req.body.photoUrl, 500) || null]);
    res.status(201).json({ message: 'Faculty member added.' });
  } catch (error) { databaseError(res, error); }
});

app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ message: 'Something went wrong. Please try again.' });
});

app.listen(port, () => console.log(`SRM University–AP portal running at http://localhost:${port}`));
