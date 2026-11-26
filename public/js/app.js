const API_URL = '';

function getLoggedInUser() {
  return JSON.parse(localStorage.getItem('user'));
}

function setMessage(text, isError = false) {
  const message = document.getElementById('message');
  if (message) {
    message.textContent = text;
    message.style.color = isError ? '#b91c1c' : '#166534';
  }
}

function logout() {
  localStorage.removeItem('user');
  window.location.href = 'login.html';
}

function requireLogin() {
  const user = getLoggedInUser();
  if (!user) {
    window.location.href = 'login.html';
  }
  return user;
}

function requireAdmin() {
  const user = requireLogin();
  if (!user.isAdmin) {
    window.location.href = 'complaints.html';
  }
  return user;
}

function requireStaff() {
  const user = requireLogin();
  if (!user.isStaff) {
    window.location.href = 'complaints.html';
  }
  return user;
}

function formatDate(dateText) {
  return new Date(dateText).toLocaleString();
}

async function loadDepartmentOptions() {
  const departmentSelect = document.getElementById('department');
  if (!departmentSelect) return;

  const response = await fetch(`${API_URL}/departments`);
  const departments = await response.json();

  if (!response.ok) {
    setMessage(departments.message, true);
    return;
  }

  departments.forEach((department) => {
    const option = document.createElement('option');
    option.value = department.id;
    option.textContent = department.name;
    departmentSelect.appendChild(option);
  });
}

async function loadStatuses() {
  const response = await fetch(`${API_URL}/statuses`);
  const statuses = await response.json();
  return response.ok ? statuses : [];
}

const registerForm = document.getElementById('registerForm');
if (registerForm) {
  registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const data = {
      name: document.getElementById('name').value,
      email: document.getElementById('email').value,
      password: document.getElementById('password').value
    };

    const response = await fetch(`${API_URL}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });

    const result = await response.json();
    setMessage(result.message, !response.ok);

    if (response.ok) {
      registerForm.reset();
    }
  });
}

const loginForm = document.getElementById('loginForm');
if (loginForm) {
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const data = {
      email: document.getElementById('email').value,
      password: document.getElementById('password').value
    };

    const response = await fetch(`${API_URL}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });

    const result = await response.json();
    setMessage(result.message, !response.ok);

    if (response.ok) {
      localStorage.setItem('user', JSON.stringify(result.user));
      if (result.user.role === 'admin') {
        window.location.href = 'admin.html';
      } else if (result.user.role === 'staff') {
        window.location.href = 'staff.html';
      } else {
        window.location.href = 'submit.html';
      }
    }
  });
}

const complaintForm = document.getElementById('complaintForm');
if (complaintForm) {
  const user = requireLogin();
  loadDepartmentOptions();

  complaintForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const data = {
      user_id: user.id,
      department_id: document.getElementById('department').value,
      title: document.getElementById('title').value,
      description: document.getElementById('description').value
    };

    const response = await fetch(`${API_URL}/complaints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });

    const result = await response.json();
    setMessage(result.message, !response.ok);

    if (response.ok) {
      complaintForm.reset();
    }
  });
}

async function loadUserComplaints() {
  const table = document.getElementById('complaintsTable');
  if (!table) return;

  const user = requireLogin();
  const response = await fetch(`${API_URL}/complaints?user_id=${user.id}`);
  const complaints = await response.json();

  if (!response.ok) {
    setMessage(complaints.message, true);
    return;
  }

  table.innerHTML = '';

  complaints.forEach((complaint) => {
    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${complaint.id}</td>
      <td>${complaint.department_name || 'Not assigned'}</td>
      <td>${complaint.title}</td>
      <td>${complaint.description}</td>
      <td class="${complaint.status === 'Resolved' ? 'status-resolved' : 'status-pending'}">${complaint.status}</td>
      <td>${formatDate(complaint.created_at)}</td>
    `;
    table.appendChild(row);
  });
}

async function loadAdminComplaints() {
  const table = document.getElementById('adminComplaintsTable');
  if (!table) return;

  requireAdmin();
  const statuses = await loadStatuses();
  const response = await fetch(`${API_URL}/complaints?admin=true`);
  const complaints = await response.json();

  if (!response.ok) {
    setMessage(complaints.message, true);
    return;
  }

  table.innerHTML = '';

  complaints.forEach((complaint) => {
    const statusOptions = statuses.map((status) => {
      const selected = Number(status.id) === Number(complaint.status_id) ? 'selected' : '';
      return `<option value="${status.id}" ${selected}>${status.name}</option>`;
    }).join('');

    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${complaint.id}</td>
      <td>${complaint.user_name}</td>
      <td>${complaint.user_email}</td>
      <td>${complaint.department_name || 'Not assigned'}</td>
      <td>${complaint.title}</td>
      <td>${complaint.description}</td>
      <td class="${complaint.status === 'Resolved' ? 'status-resolved' : 'status-pending'}">${complaint.status}</td>
      <td>
        <select onchange="updateComplaintStatus(${complaint.id}, this.value)">
          ${statusOptions}
        </select>
      </td>
    `;
    table.appendChild(row);
  });
}

async function loadStaffComplaints() {
  const table = document.getElementById('staffComplaintsTable');
  if (!table) return;

  const staff = requireStaff();
  const departmentName = document.getElementById('staffDepartmentName');
  if (departmentName) {
    departmentName.textContent = staff.department_name || 'Your Department';
  }

  const statuses = await loadStatuses();
  const response = await fetch(`${API_URL}/complaints?staff_id=${staff.id}`);
  const complaints = await response.json();

  if (!response.ok) {
    setMessage(complaints.message, true);
    return;
  }

  table.innerHTML = '';

  complaints.forEach((complaint) => {
    const statusOptions = statuses.map((status) => {
      const selected = Number(status.id) === Number(complaint.status_id) ? 'selected' : '';
      return `<option value="${status.id}" ${selected}>${status.name}</option>`;
    }).join('');

    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${complaint.id}</td>
      <td>${complaint.user_name}</td>
      <td>${complaint.user_email}</td>
      <td>${complaint.department_name || 'Not assigned'}</td>
      <td>${complaint.title}</td>
      <td>${complaint.description}</td>
      <td class="${complaint.status === 'Resolved' ? 'status-resolved' : 'status-pending'}">${complaint.status}</td>
      <td>
        <select onchange="updateComplaintStatus(${complaint.id}, this.value)">
          ${statusOptions}
        </select>
      </td>
    `;
    table.appendChild(row);
  });
}

async function updateComplaintStatus(id, status) {
  const user = getLoggedInUser();
  const response = await fetch(`${API_URL}/complaints/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      status_id: status,
      role: user.role,
      staff_id: user.isStaff ? user.id : null
    })
  });

  const result = await response.json();
  setMessage(result.message, !response.ok);

  if (response.ok) {
    loadAdminComplaints();
  }
}

loadUserComplaints();
loadAdminComplaints();
loadStaffComplaints();
