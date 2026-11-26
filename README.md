# Complaint Management System

A simple DBMS mini project using HTML, CSS, JavaScript, Node.js, Express, and MySQL.

## Features

- User registration and login
- Submit complaints with title and description
- Select department while submitting a complaint
- View complaints submitted by the logged-in user
- Admin can view all complaints
- Staff can view complaints from their own department
- Admin and staff can update complaint status using the statuses table

## Project Structure

```text
complaint-management-system/
  public/
    css/style.css
    js/app.js
    index.html
    login.html
    register.html
    submit.html
    complaints.html
    admin.html
    staff.html
  src/
    db.js
  .env.example
  package.json
  NORMALIZATION.md
  setupDatabase.js
  schema.sql
  server.js
```

## Database Setup

Run the database setup script:

```bash
npm run setup-db
```

Or open MySQL and run:

```sql
SOURCE path/to/schema.sql;
```

Or copy the SQL from `schema.sql` and run it in MySQL Workbench/phpMyAdmin.

The project uses these five main tables:

```text
users
departments
complaints
staff
statuses
```

The normalized database explanation is available in `NORMALIZATION.md`.

## Backend Setup

Install dependencies:

```bash
npm install
```

Create a `.env` file by copying `.env.example`:

```text
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=complaint_management
PORT=3000
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=admin123
```

Start the server:

```bash
npm start
```

Open the project in your browser:

```text
http://localhost:3000
```

## Admin Login

```text
Email: admin@example.com
Password: admin123
```

## Staff Login

```text
Computer Science: cs.staff@example.com / cs123
Electrical: electrical.staff@example.com / electrical123
Civil: civil.staff@example.com / civil123
Administration: admin.staff@example.com / adminstaff123
```

Admin is a separate system login from `.env`. Staff users are stored in the `staff` table.
Each staff account can view and update only complaints from its own department.

## API Routes

```text
POST /register
POST /login
POST /complaints
GET /complaints
PUT /complaints/:id
GET /departments
GET /statuses
```

This project keeps authentication simple for learning purposes by storing the logged-in user in browser `localStorage`.
