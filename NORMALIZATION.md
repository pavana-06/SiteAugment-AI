# Database Normalization

This Complaint Management System uses a normalized database design with five main tables:

```text
users
departments
staff
statuses
complaints
```

## Unnormalized Design Problem

If all complaint details were stored in one table, it could look like this:

```text
complaint_id
user_name
user_email
user_password
department_name
staff_name
staff_email
staff_password
complaint_title
complaint_description
status_name
created_at
```

This design has problems:

- User details repeat for every complaint submitted by the same user.
- Department names repeat in many complaint records.
- Staff details repeat for every department complaint.
- Status values like Pending and Resolved repeat as plain text.
- Updating a department name or status name requires changes in many rows.

To avoid these problems, the database is normalized.

## First Normal Form (1NF)

A table is in 1NF when:

- Each column contains atomic values.
- There are no repeating groups.
- Each row is uniquely identified by a primary key.

In this project:

- `users.id` uniquely identifies each user.
- `departments.id` uniquely identifies each department.
- `staff.id` uniquely identifies each staff member.
- `statuses.id` uniquely identifies each complaint status.
- `complaints.id` uniquely identifies each complaint.

All columns contain single values. For example, a complaint has one title, one description, one department, and one status.

## Second Normal Form (2NF)

A table is in 2NF when:

- It is already in 1NF.
- Every non-key column depends on the whole primary key.

In this project, every table uses a single-column primary key, so there are no partial dependencies.

Examples:

- In `users`, `name`, `email`, and `password` depend only on `users.id`.
- In `departments`, `name` depends only on `departments.id`.
- In `statuses`, `name` depends only on `statuses.id`.
- In `staff`, staff details depend only on `staff.id`.
- In `complaints`, complaint details depend only on `complaints.id`.

## Third Normal Form (3NF)

A table is in 3NF when:

- It is already in 2NF.
- Non-key columns do not depend on other non-key columns.

This project avoids transitive dependencies by separating repeated data into different tables.

Examples:

- Department name is stored only in `departments`, not repeatedly in `complaints`.
- Status name is stored only in `statuses`, not repeatedly in `complaints`.
- User name and email are stored only in `users`, not repeatedly in `complaints`.
- Staff department is stored using `department_id`, not by repeating department text.

The `complaints` table stores foreign keys instead of repeated text:

```text
user_id
department_id
status_id
```

This makes the design normalized and easier to maintain.

## Final Normalized Tables

### users

Stores normal users who submit complaints.

```text
id          Primary Key
name
email      Unique
password
```

### departments

Stores department names only once.

```text
id          Primary Key
name        Unique
```

### staff

Stores staff login details. Each staff member belongs to one department.

```text
id              Primary Key
name
email           Unique
password
department_id   Foreign Key references departments(id)
```

### statuses

Stores allowed complaint statuses.

```text
id          Primary Key
name        Unique
```

Current status values:

```text
Pending
Resolved
```

### complaints

Stores complaint records and links them to users, departments, and statuses.

```text
id              Primary Key
user_id         Foreign Key references users(id)
department_id   Foreign Key references departments(id)
status_id       Foreign Key references statuses(id)
title
description
created_at
```

## Relationships

```text
users 1 ---- many complaints
departments 1 ---- many complaints
departments 1 ---- many staff
statuses 1 ---- many complaints
```

## Benefits of Normalization

- Reduces duplicate data.
- Improves data consistency.
- Makes updates easier.
- Prevents invalid department and status values.
- Allows each department staff member to manage only their own department complaints.
- Keeps the project clear and suitable for a DBMS mini project.
