CREATE DATABASE IF NOT EXISTS complaint_management;
USE complaint_management;

CREATE TABLE IF NOT EXISTS users (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS departments (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS statuses (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS staff (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  department_id INT,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS complaints (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  department_id INT,
  status_id INT NOT NULL DEFAULT 1,
  title VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
  FOREIGN KEY (status_id) REFERENCES statuses(id)
);

INSERT IGNORE INTO departments (id, name) VALUES
(1, 'Computer Science'),
(2, 'Electrical'),
(3, 'Civil'),
(4, 'Administration');

INSERT IGNORE INTO statuses (id, name) VALUES
(1, 'Pending'),
(2, 'Resolved');

-- Default department staff logins:
-- Computer Science: cs.staff@example.com / cs123
-- Electrical: electrical.staff@example.com / electrical123
-- Civil: civil.staff@example.com / civil123
-- Administration: admin.staff@example.com / adminstaff123
INSERT IGNORE INTO staff (id, name, email, password, department_id) VALUES
(1, 'Computer Science Staff', 'cs.staff@example.com', '$2b$10$2Mwc530JMY8pIYQVMJMb3eW/EOFy9VlwLO4hRL783Oco3FOTWH5DO', 1),
(2, 'Electrical Staff', 'electrical.staff@example.com', '$2b$10$GxkPsVnCezXmC87YcXzpgeUZQUVZA8w5J9upi7/Os0YgZfdSAESqS', 2),
(3, 'Civil Staff', 'civil.staff@example.com', '$2b$10$LYVQfhEzdwI.oB1mrcn.AOISN/ACExhA.K2ZLM3deDC3ce.TaeyaS', 3),
(4, 'Administration Staff', 'admin.staff@example.com', '$2b$10$lYCrd.ZdP4kgseSXAr7YzuxoLhGa06Q8Q4CYBotLNd5UHQS8xjXfi', 4);
