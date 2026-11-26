const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const path = require('path');
require('dotenv').config();

const db = require('./src/db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@example.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

function getDatabaseErrorMessage(defaultMessage, error) {
  if (error.code === 'ER_ACCESS_DENIED_ERROR') {
    return `${defaultMessage} Check DB_USER and DB_PASSWORD in your .env file.`;
  }

  if (error.code === 'ER_BAD_DB_ERROR') {
    return `${defaultMessage} Database not found. Import schema.sql first.`;
  }

  if (error.code === 'ER_NO_SUCH_TABLE') {
    return `${defaultMessage} Table not found. Import schema.sql first.`;
  }

  return defaultMessage;
}

app.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required.' });
    }

    const [existingUsers] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existingUsers.length > 0) {
      return res.status(409).json({ message: 'Email already registered.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await db.query(
      'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
      [name, email, hashedPassword]
    );

    res.status(201).json({ message: 'Registration successful. Please login.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: getDatabaseErrorMessage('Server error during registration.', error)
    });
  }
});

app.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
      return res.json({
        message: 'Admin login successful.',
        user: {
          id: 0,
          name: 'Admin',
          email: ADMIN_EMAIL,
          role: 'admin',
          isAdmin: true,
          isStaff: false
        }
      });
    }

    const [staffMembers] = await db.query(
      `SELECT staff.*, departments.name AS department_name
       FROM staff
       LEFT JOIN departments ON staff.department_id = departments.id
       WHERE staff.email = ?`,
      [email]
    );
    if (staffMembers.length > 0) {
      const staff = staffMembers[0];
      const passwordMatches = await bcrypt.compare(password, staff.password);

      if (!passwordMatches) {
        return res.status(401).json({ message: 'Invalid email or password.' });
      }

      return res.json({
        message: 'Staff login successful.',
        user: {
          id: staff.id,
          name: staff.name,
          email: staff.email,
          department_id: staff.department_id,
          department_name: staff.department_name,
          role: 'staff',
          isAdmin: false,
          isStaff: true
        }
      });
    }

    const [users] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
    if (users.length === 0) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const user = users[0];
    const passwordMatches = await bcrypt.compare(password, user.password);
    if (!passwordMatches) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    res.json({
      message: 'Login successful.',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: 'user',
        isAdmin: false,
        isStaff: false
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: getDatabaseErrorMessage('Server error during login.', error)
    });
  }
});

app.get('/departments', async (req, res) => {
  try {
    const [departments] = await db.query('SELECT id, name FROM departments ORDER BY name');
    res.json(departments);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: getDatabaseErrorMessage('Server error while fetching departments.', error)
    });
  }
});

app.get('/statuses', async (req, res) => {
  try {
    const [statuses] = await db.query('SELECT id, name FROM statuses ORDER BY id');
    res.json(statuses);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: getDatabaseErrorMessage('Server error while fetching statuses.', error)
    });
  }
});

app.post('/complaints', async (req, res) => {
  try {
    const { user_id, department_id, title, description } = req.body;

    if (!user_id || !department_id || !title || !description) {
      return res.status(400).json({
        message: 'User ID, department, title, and description are required.'
      });
    }

    await db.query(
      `INSERT INTO complaints (user_id, department_id, status_id, title, description)
       VALUES (?, ?, 1, ?, ?)`,
      [user_id, department_id, title, description]
    );

    res.status(201).json({ message: 'Complaint submitted successfully.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: getDatabaseErrorMessage('Server error while submitting complaint.', error)
    });
  }
});

app.get('/complaints', async (req, res) => {
  try {
    const { user_id, admin, staff_id } = req.query;

    if (admin === 'true') {
      const [complaints] = await db.query(
        `SELECT complaints.id, complaints.title, complaints.description, complaints.created_at,
                users.name AS user_name, users.email AS user_email,
                departments.name AS department_name,
                statuses.id AS status_id, statuses.name AS status
         FROM complaints
         JOIN users ON complaints.user_id = users.id
         LEFT JOIN departments ON complaints.department_id = departments.id
         JOIN statuses ON complaints.status_id = statuses.id
         ORDER BY complaints.created_at DESC`
      );
      return res.json(complaints);
    }

    if (staff_id) {
      const [staffMembers] = await db.query(
        'SELECT department_id FROM staff WHERE id = ?',
        [staff_id]
      );

      if (staffMembers.length === 0) {
        return res.status(404).json({ message: 'Staff member not found.' });
      }

      const [complaints] = await db.query(
        `SELECT complaints.id, complaints.title, complaints.description, complaints.created_at,
                users.name AS user_name, users.email AS user_email,
                departments.name AS department_name,
                statuses.id AS status_id, statuses.name AS status
         FROM complaints
         JOIN users ON complaints.user_id = users.id
         LEFT JOIN departments ON complaints.department_id = departments.id
         JOIN statuses ON complaints.status_id = statuses.id
         WHERE complaints.department_id = ?
         ORDER BY complaints.created_at DESC`,
        [staffMembers[0].department_id]
      );

      return res.json(complaints);
    }

    if (!user_id) {
      return res.status(400).json({ message: 'User ID is required.' });
    }

    const [complaints] = await db.query(
      `SELECT complaints.id, complaints.title, complaints.description, complaints.created_at,
              departments.name AS department_name,
              statuses.name AS status
       FROM complaints
       LEFT JOIN departments ON complaints.department_id = departments.id
       JOIN statuses ON complaints.status_id = statuses.id
       WHERE complaints.user_id = ?
       ORDER BY complaints.created_at DESC`,
      [user_id]
    );

    res.json(complaints);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: getDatabaseErrorMessage('Server error while fetching complaints.', error)
    });
  }
});

app.put('/complaints/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, status_id, role, staff_id } = req.body;

    let newStatusId = status_id;

    if (!newStatusId && status) {
      const [statuses] = await db.query('SELECT id FROM statuses WHERE name = ?', [status]);
      if (statuses.length > 0) {
        newStatusId = statuses[0].id;
      }
    }

    if (!newStatusId) {
      return res.status(400).json({ message: 'Status must be Pending or Resolved.' });
    }

    if (role !== 'admin') {
      if (!staff_id) {
        return res.status(403).json({ message: 'Only admin or department staff can update status.' });
      }

      const [staffRows] = await db.query(
        'SELECT department_id FROM staff WHERE id = ?',
        [staff_id]
      );

      if (staffRows.length === 0) {
        return res.status(403).json({ message: 'Staff member not found.' });
      }

      const [complaintRows] = await db.query(
        'SELECT department_id FROM complaints WHERE id = ?',
        [id]
      );

      if (complaintRows.length === 0) {
        return res.status(404).json({ message: 'Complaint not found.' });
      }

      if (Number(staffRows[0].department_id) !== Number(complaintRows[0].department_id)) {
        return res.status(403).json({
          message: 'Staff can update only their own department complaints.'
        });
      }
    }

    const [result] = await db.query(
      'UPDATE complaints SET status_id = ? WHERE id = ?',
      [newStatusId, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Complaint not found.' });
    }

    res.json({ message: 'Complaint status updated successfully.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: getDatabaseErrorMessage('Server error while updating status.', error)
    });
  }
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
