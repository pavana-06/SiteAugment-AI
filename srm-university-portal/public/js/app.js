(() => {
  const $ = (selector, parent = document) => parent.querySelector(selector);
  const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
  const escapeHtml = (value = '') => String(value)
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');
  const capitalize = (value = '') => value.charAt(0).toUpperCase() + value.slice(1);
  const amount = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value || 0));
  const formatDate = (value, options = { day: 'numeric', month: 'short', year: 'numeric' }) => new Intl.DateTimeFormat('en-IN', options).format(new Date(value));
  const formatEventDate = (value) => ({ day: new Intl.DateTimeFormat('en-IN', { day: '2-digit' }).format(new Date(value)), month: new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(new Date(value)).toUpperCase() });
  const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

  let toastTimeout;
  function showToast(message, isError = false) {
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.toggle('error', isError);
    toast.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toast.classList.remove('show'), 4200);
  }

  async function api(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) },
      ...options
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || 'Something went wrong. Please try again.');
    return data;
  }

  async function withButton(button, action) {
    const original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = 'Please wait…';
    try { await action(); } finally { button.disabled = false; button.innerHTML = original; }
  }

  function setYear() {
    $$('#year').forEach((element) => { element.textContent = new Date().getFullYear(); });
  }

  function initNav() {
    const toggle = $('.nav-toggle');
    const nav = $('.main-nav');
    if (toggle && nav) {
      toggle.addEventListener('click', () => {
        const open = nav.classList.toggle('open');
        toggle.setAttribute('aria-expanded', String(open));
      });
      $$('a', nav).forEach((link) => link.addEventListener('click', () => nav.classList.remove('open')));
    }
  }

  function dateLabel() {
    const node = $('#today-date');
    if (node) node.textContent = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  }

  function programOptions(programs, selected = '') {
    return `<option value="">Choose a programme</option>${programs.map((program) => `<option value="${program.id}" ${String(selected) === String(program.id) ? 'selected' : ''}>${escapeHtml(program.name)}</option>`).join('')}`;
  }

  async function loadPrograms(select) {
    if (!select) return [];
    try {
      const programs = await api('/api/programs');
      select.innerHTML = select.id === 'register-program'
        ? `<option value="">Choose your programme</option>${programs.map((program) => `<option value="${escapeHtml(program.name)}">${escapeHtml(program.name)}</option>`).join('')}`
        : programOptions(programs);
      return programs;
    } catch (error) {
      select.innerHTML = '<option value="">Unable to load programmes</option>';
      showToast(error.message, true);
      return [];
    }
  }

  async function initLandingPage() {
    const programGrid = $('#program-grid');
    if (!programGrid) return;
    try {
      const [programs, courses, faculty, notices, events] = await Promise.all([
        api('/api/programs'), api('/api/courses'), api('/api/faculty'), api('/api/notices'), api('/api/events')
      ]);
      programGrid.innerHTML = programs.slice(0, 6).map((program) => `
        <article class="program-card">
          <span class="program-level">${escapeHtml(program.level)} · ${escapeHtml(program.department || 'SRM University–AP')}</span>
          <h3>${escapeHtml(program.name)}</h3>
          <p>${escapeHtml(program.description || 'A rigorous, future-facing programme.')}</p>
          <div class="program-meta"><span>${escapeHtml(program.duration)}</span><span>${program.seats ? `${program.seats} seats` : 'Research'}</span></div>
        </article>`).join('') || '<div class="loading-card">Programmes will be published soon.</div>';
      const courseList = $('#course-list');
      if (courseList) courseList.innerHTML = courses.slice(0, 5).map((course) => `
        <div class="course-item"><code>${escapeHtml(course.code)}</code><strong>${escapeHtml(course.title)}</strong><span>${course.credits} credits · Sem ${course.semester || '—'}</span></div>`).join('');
      const facultyGrid = $('#faculty-grid');
      if (facultyGrid) facultyGrid.innerHTML = faculty.slice(0, 4).map((member) => `
        <article class="faculty-card"><span class="faculty-dept">${escapeHtml(member.department || 'SRM University–AP')}</span><h3>${escapeHtml(member.name)}</h3><p>${escapeHtml(member.designation)}</p><p>${escapeHtml(member.specialization || '')}</p><a href="mailto:${encodeURIComponent(member.email)}">${escapeHtml(member.email)} ↗</a></article>`).join('') || '<div class="loading-card">Faculty directory will be available soon.</div>';
      const noticeList = $('#notice-list');
      if (noticeList) noticeList.innerHTML = notices.slice(0, 4).map((notice) => `
        <article class="notice-item"><time>${formatDate(notice.publishedAt, { day: '2-digit', month: 'short' }).toUpperCase()}</time><h3>${escapeHtml(notice.title)}</h3><span>${escapeHtml(notice.category)}</span></article>`).join('') || '<p>Campus notices will be posted here.</p>';
      const eventList = $('#event-list');
      if (eventList) eventList.innerHTML = events.slice(0, 3).map((event) => {
        const date = formatEventDate(event.startsAt);
        return `<article class="event-item"><div class="event-date"><strong>${date.day}</strong><span>${date.month}</span></div><div><h3>${escapeHtml(event.title)}</h3><p><span>${escapeHtml(event.location || 'SRM University–AP')}</span> · ${formatDate(event.startsAt, { hour: 'numeric', minute: '2-digit' })}</p></div></article>`;
      }).join('') || '<p>Campus events will be posted here.</p>';
    } catch (error) {
      programGrid.innerHTML = '<div class="loading-card">We could not load academic information at the moment.</div>';
      showToast('Live campus information is currently unavailable.', true);
    }
  }

  function initLogin() {
    const form = $('#login-form');
    if (!form) return;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const button = $('button[type="submit"]', form);
      withButton(button, async () => {
        const body = Object.fromEntries(new FormData(form));
        const result = await api('/api/auth/login', { method: 'POST', body: JSON.stringify(body) });
        showToast(result.message);
        setTimeout(() => { window.location.href = result.user.role === 'student' ? 'portal.html' : 'official.html'; }, 350);
      }).catch((error) => showToast(error.message, true));
    });
  }

  function initRegister() {
    const form = $('#register-form');
    if (!form) return;
    loadPrograms($('#register-program'));
    const studentFields = $('#student-fields');
    const officialCode = $('#official-code-field');
    $$('[data-role-button]').forEach((button) => {
      button.addEventListener('click', () => {
        const role = button.dataset.roleButton;
        $$('[data-role-button]').forEach((item) => item.classList.toggle('active', item === button));
        $('input[name="role"]', form).value = role;
        studentFields.classList.toggle('hidden', role !== 'student');
        officialCode.classList.toggle('hidden', role !== 'official');
        $('select[name="program"]', form).required = role === 'student';
        $('input[name="registrationNumber"]', form).required = role === 'student';
        $('input[name="officialCode"]', form).required = role === 'official';
      });
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const password = $('input[name="password"]', form).value;
      if (password !== $('input[name="confirmPassword"]', form).value) return showToast('Passwords do not match.', true);
      const button = $('button[type="submit"]', form);
      withButton(button, async () => {
        const body = Object.fromEntries(new FormData(form));
        const result = await api('/api/auth/register', { method: 'POST', body: JSON.stringify(body) });
        showToast(result.message);
        setTimeout(() => { window.location.href = result.user.role === 'student' ? 'portal.html' : 'official.html'; }, 350);
      }).catch((error) => showToast(error.message, true));
    });
  }

  function initApplication() {
    const form = $('#application-form');
    if (!form) return;
    loadPrograms($('#application-program'));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const button = $('button[type="submit"]', form);
      withButton(button, async () => {
        const body = Object.fromEntries(new FormData(form));
        const result = await api('/api/applications', { method: 'POST', body: JSON.stringify(body) });
        form.reset();
        showToast(`Application submitted. Your reference is ${result.applicationNumber}.`);
      }).catch((error) => showToast(error.message, true));
    });
  }

  function statusClass(value) { return escapeHtml(String(value).replaceAll(' ', '-')); }
  function metric(label, value, detail, icon) {
    return `<article class="metric-card"><div class="metric-label"><span>${escapeHtml(label)}</span><span>${icon}</span></div><strong>${escapeHtml(value)}</strong><small>${escapeHtml(detail)}</small></article>`;
  }

  function renderStudentDashboard(user, data) {
    const target = $('#student-dashboard');
    const profile = data.profile || {};
    $('#student-name').textContent = user.fullName;
    $('#student-reg').textContent = profile.registrationNumber || 'Student portal';
    $('#student-initials').textContent = initials(user.fullName);
    target.innerHTML = `
      <section id="overview"><div class="dashboard-title"><div><p class="eyebrow">GOOD TO SEE YOU</p><h1>${escapeHtml(user.fullName.split(' ')[0])}, <i>keep going.</i></h1></div><p>${escapeHtml(profile.program || 'SRM University–AP')} · Semester ${escapeHtml(profile.semester || '—')}</p></div>
      <div class="dashboard-stats">${metric('Overall attendance', `${data.summary.overallAttendance}%`, 'Across enrolled courses', '◔')}${metric('Current courses', String(data.summary.courses), 'Semester ' + (profile.semester || '—'), '◫')}${metric('Fee status', data.summary.dueFees ? amount(data.summary.dueFees) : 'All clear', data.summary.dueFees ? 'Amount currently due' : 'No balance due', '₹')}</div>
      <div class="portal-grid"><article class="info-panel"><div class="panel-heading"><h2>This week’s timetable</h2><a href="#timetable">View all →</a></div><div class="schedule-list">${data.timetable.slice(0, 5).map((entry) => `<div class="schedule-item"><time>${escapeHtml(entry.weekday.slice(0, 3).toUpperCase())}<br />${escapeHtml(entry.startTime)}</time><div><strong>${escapeHtml(entry.title)}</strong><span>${escapeHtml(entry.code)} · ${escapeHtml(entry.endTime)}</span></div><b>${escapeHtml(entry.room || 'TBA')}</b></div>`).join('') || '<p class="small-muted">No classes have been scheduled yet.</p>'}</div></article><article class="info-panel"><div class="panel-heading"><h2>Latest notices</h2><a href="#notices">All notices →</a></div><div class="notice-mini">${data.notices.map((notice) => `<a href="#notices"><span>${escapeHtml(notice.category)} · ${formatDate(notice.publishedAt, { day: 'numeric', month: 'short' })}</span><strong>${escapeHtml(notice.title)}</strong></a>`).join('') || '<p class="small-muted">No notices yet.</p>'}</div></article></div></section>
      <section id="timetable" class="portal-section"><div class="dashboard-title"><div><p class="eyebrow">YOUR WEEK</p><h1>Timetable</h1></div></div><article class="info-panel table-wrapper"><table class="data-table"><thead><tr><th>DAY</th><th>TIME</th><th>COURSE</th><th>ROOM</th></tr></thead><tbody>${data.timetable.map((entry) => `<tr><td>${escapeHtml(entry.weekday)}</td><td>${escapeHtml(entry.startTime)} – ${escapeHtml(entry.endTime)}</td><td><strong>${escapeHtml(entry.title)}</strong><br /><span class="small-muted">${escapeHtml(entry.code)}</span></td><td>${escapeHtml(entry.room || 'TBA')}</td></tr>`).join('') || '<tr><td colspan="4">No timetable entries yet.</td></tr>'}</tbody></table></article></section>
      <section id="academics" class="portal-section"><div class="dashboard-title"><div><p class="eyebrow">YOUR ACADEMIC PROGRESS</p><h1>Academics</h1></div></div><div class="portal-grid"><article class="info-panel"><div class="panel-heading"><h2>Attendance</h2><span class="small-muted">Target: 75%</span></div><div class="attendance-bars">${data.attendance.map((record) => `<div><div class="attendance-bar-head"><strong>${escapeHtml(record.code)} · ${escapeHtml(record.title)}</strong><span>${record.percentage}% (${record.classesAttended}/${record.classesHeld})</span></div><div class="bar ${Number(record.percentage) < 75 ? 'low' : ''}"><span style="width:${Math.max(0, Math.min(100, Number(record.percentage)))}%"></span></div></div>`).join('') || '<p class="small-muted">Attendance has not been recorded yet.</p>'}</div></article><article class="info-panel table-wrapper"><div class="panel-heading"><h2>Assessment results</h2></div><table class="data-table"><thead><tr><th>COURSE</th><th>ASSESSMENT</th><th>SCORE</th><th>GRADE</th></tr></thead><tbody>${data.grades.map((grade) => `<tr><td><strong>${escapeHtml(grade.code)}</strong><br /><span class="small-muted">${escapeHtml(grade.title)}</span></td><td>${escapeHtml(grade.assessment)}</td><td>${grade.score ?? '—'}</td><td><strong>${escapeHtml(grade.grade)}</strong></td></tr>`).join('') || '<tr><td colspan="4">Grades will appear here when published.</td></tr>'}</tbody></table></article></div></section>
      <section id="fees" class="portal-section"><div class="dashboard-title"><div><p class="eyebrow">FINANCE</p><h1>Fees</h1></div></div><article class="info-panel table-wrapper"><table class="data-table"><thead><tr><th>INVOICE</th><th>DESCRIPTION</th><th>AMOUNT</th><th>DUE DATE</th><th>STATUS</th></tr></thead><tbody>${data.fees.map((fee) => `<tr><td>${escapeHtml(fee.invoiceNumber)}</td><td><strong>${escapeHtml(fee.description)}</strong></td><td>${amount(fee.amount)}</td><td>${formatDate(fee.dueDate)}</td><td><span class="status-badge ${statusClass(fee.status)}">${escapeHtml(fee.status)}</span></td></tr>`).join('') || '<tr><td colspan="5">No fee records available.</td></tr>'}</tbody></table></article></section>
      <section id="materials" class="portal-section"><div class="dashboard-title"><div><p class="eyebrow">COURSE RESOURCES</p><h1>Materials</h1></div></div><div class="material-list">${data.materials.map((material) => `<article class="material-card"><span>${escapeHtml(material.code)} · ${escapeHtml(material.materialType)}</span><strong>${escapeHtml(material.title)}</strong><a href="${escapeHtml(material.url)}" ${material.url.startsWith('http') ? 'target="_blank" rel="noreferrer"' : ''}>Open resource →</a></article>`).join('') || '<p class="small-muted">Course materials will appear here.</p>'}</div></section>
      <section id="notices" class="portal-section"><div class="dashboard-title"><div><p class="eyebrow">CAMPUS UPDATES</p><h1>Notices</h1></div></div><article class="info-panel"><div class="notice-mini">${data.notices.map((notice) => `<div><span>${escapeHtml(notice.category)} · ${formatDate(notice.publishedAt)}</span><strong>${escapeHtml(notice.title)}</strong></div>`).join('') || '<p class="small-muted">No notices available.</p>'}</div></article></section>`;
    wirePortalNav('[data-portal-tab]');
  }

  function wirePortalNav(selector) {
    $$(selector).forEach((link) => link.addEventListener('click', () => {
      $$(selector).forEach((item) => item.classList.toggle('active', item === link));
      $('.portal-sidebar')?.classList.remove('open');
    }));
  }

  async function initStudentPortal() {
    if (!$('#student-dashboard')) return;
    try {
      const { user } = await api('/api/auth/me');
      if (user.role !== 'student') { window.location.replace('official.html'); return; }
      const data = await api('/api/student/dashboard');
      renderStudentDashboard(user, data);
    } catch (error) {
      if (error.message.includes('sign in') || error.message.includes('unavailable')) window.location.replace('login.html');
      else { $('#student-dashboard').innerHTML = `<div class="dashboard-loading">${escapeHtml(error.message)}</div>`; showToast(error.message, true); }
    }
  }

  function renderOfficialDashboard(user, dashboard, applications, students, departments) {
    const target = $('#official-dashboard');
    $('#official-name').textContent = user.fullName;
    $('#official-initials').textContent = initials(user.fullName);
    const departmentOptions = `<option value="">Choose department</option>${departments.map((department) => `<option value="${department.id}">${escapeHtml(department.name)}</option>`).join('')}`;
    target.innerHTML = `
      <div class="official-content"><section id="overview"><div class="dashboard-title"><div><p class="eyebrow">OPERATIONS OVERVIEW</p><h1>Good morning, <i>${escapeHtml(user.fullName.split(' ')[0])}.</i></h1></div><p>Here’s what needs your attention today.</p></div><div class="dashboard-stats">${metric('Students', String(dashboard.summary.students), 'Active student accounts', '◉')}${metric('Open applications', String(dashboard.summary.applications), 'Submitted or under review', '▤')}${metric('Faculty directory', String(dashboard.summary.faculty), 'Published profiles', '◇')}</div><div class="portal-grid"><article class="info-panel"><div class="panel-heading"><h2>Recent applications</h2><a href="#admissions">Manage applications →</a></div><div class="table-wrapper"><table class="data-table"><thead><tr><th>APPLICANT</th><th>PROGRAMME</th><th>STATUS</th></tr></thead><tbody>${dashboard.recentApplications.map((application) => `<tr><td><strong>${escapeHtml(application.fullName)}</strong><br /><span class="small-muted">${escapeHtml(application.applicationNumber)}</span></td><td>${escapeHtml(application.program || '—')}</td><td><span class="status-badge ${statusClass(application.status)}">${escapeHtml(application.status)}</span></td></tr>`).join('') || '<tr><td colspan="3">No applications submitted yet.</td></tr>'}</tbody></table></div></article><article class="info-panel"><div class="panel-heading"><h2>Recently published</h2><a href="#publish">Publish update →</a></div><div class="notice-mini">${dashboard.recentNotices.map((notice) => `<a href="#publish"><span>${escapeHtml(notice.category)} · ${formatDate(notice.publishedAt, { day: 'numeric', month: 'short' })}</span><strong>${escapeHtml(notice.title)}</strong></a>`).join('') || '<p class="small-muted">No notices yet.</p>'}</div></article></div></section>
      <section id="publish" class="operations-section"><div class="dashboard-title"><div><p class="eyebrow">CAMPUS COMMUNICATIONS</p><h1>Publish updates</h1></div></div><div class="operations-grid"><article class="info-panel"><div class="panel-heading"><h2>New notice</h2><span class="small-muted">Visible to campus</span></div><form id="notice-form" class="operations-form"><label>Notice title<input name="title" maxlength="220" required placeholder="Enter a clear headline" /></label><label>Category<select name="category" required><option>Academic</option><option>Examination</option><option>Campus</option><option>Urgent</option><option>General</option></select></label><label>Details<textarea name="body" rows="5" maxlength="4000" required placeholder="Share the information students and staff need."></textarea></label><label class="check-label"><input name="isPinned" type="checkbox" /><span>Pin this notice to the top</span></label><button class="button button-dark" type="submit">Publish notice <span>→</span></button></form></article><article class="info-panel"><div class="panel-heading"><h2>New event</h2><span class="small-muted">Add to campus calendar</span></div><form id="event-form" class="operations-form"><label>Event title<input name="title" maxlength="220" required placeholder="Event name" /></label><div class="two-fields"><label>Location<input name="location" maxlength="180" required placeholder="Venue" /></label><label>Registration link <span class="optional">Optional</span><input name="registrationUrl" type="url" placeholder="https://…" /></label></div><div class="two-fields"><label>Starts<input name="startsAt" type="datetime-local" required /></label><label>Ends <span class="optional">Optional</span><input name="endsAt" type="datetime-local" /></label></div><label>Description<textarea name="description" rows="4" maxlength="4000" required placeholder="Describe the event and who should attend."></textarea></label><button class="button button-dark" type="submit">Publish event <span>→</span></button></form></article></div></section>
      <section id="admissions" class="operations-section"><div class="dashboard-title"><div><p class="eyebrow">ADMISSION MANAGEMENT</p><h1>Applications</h1></div><p>${applications.length} total records</p></div><article class="info-panel table-wrapper"><table class="data-table"><thead><tr><th>APPLICATION</th><th>APPLICANT</th><th>PROGRAMME</th><th>SCORE</th><th>STATUS</th><th></th></tr></thead><tbody>${applications.map((application) => `<tr data-application-row="${application.id}"><td>${escapeHtml(application.applicationNumber)}<br /><span class="small-muted">${formatDate(application.appliedAt)}</span></td><td><strong>${escapeHtml(application.fullName)}</strong><br /><span class="small-muted">${escapeHtml(application.email)}</span></td><td>${escapeHtml(application.program || '—')}</td><td>${application.score ?? '—'}</td><td><select class="inline-select" data-application-status><option ${application.status === 'Submitted' ? 'selected' : ''}>Submitted</option><option ${application.status === 'Under review' ? 'selected' : ''}>Under review</option><option ${application.status === 'Offer made' ? 'selected' : ''}>Offer made</option><option ${application.status === 'Waitlisted' ? 'selected' : ''}>Waitlisted</option><option ${application.status === 'Closed' ? 'selected' : ''}>Closed</option></select></td><td><button class="table-action" data-save-application>Save</button></td></tr>`).join('') || '<tr><td colspan="6">No applications have been submitted yet.</td></tr>'}</tbody></table></article></section>
      <section id="students" class="operations-section"><div class="dashboard-title"><div><p class="eyebrow">STUDENT ADMINISTRATION</p><h1>Student records</h1></div><p>${students.length} enrolled portal accounts</p></div><article class="info-panel table-wrapper"><table class="data-table"><thead><tr><th>STUDENT</th><th>REGISTRATION</th><th>PROGRAMME</th><th>SEMESTER</th><th>ACCOUNT</th><th></th></tr></thead><tbody>${students.map((student) => `<tr data-student-row="${student.id}"><td><strong>${escapeHtml(student.fullName)}</strong><br /><span class="small-muted">${escapeHtml(student.email)}</span></td><td>${escapeHtml(student.registrationNumber)}</td><td>${escapeHtml(student.program)}</td><td><select class="inline-select" data-student-semester>${Array.from({ length: 8 }, (_, i) => `<option value="${i + 1}" ${Number(student.semester) === i + 1 ? 'selected' : ''}>Sem ${i + 1}</option>`).join('')}</select></td><td><select class="inline-select" data-student-active><option value="true" ${student.isActive ? 'selected' : ''}>Active</option><option value="false" ${!student.isActive ? 'selected' : ''}>Inactive</option></select></td><td><button class="table-action" data-save-student>Save</button></td></tr>`).join('') || '<tr><td colspan="6">No student records found.</td></tr>'}</tbody></table></article></section>
      <section id="faculty" class="operations-section"><div class="dashboard-title"><div><p class="eyebrow">PEOPLE DIRECTORY</p><h1>Add faculty</h1></div></div><article class="info-panel"><form id="faculty-form" class="operations-form"><div class="two-fields"><label>Full name<input name="name" maxlength="150" required placeholder="Dr. Name" /></label><label>Designation<input name="designation" maxlength="150" required placeholder="Associate Professor" /></label></div><div class="two-fields"><label>Department<select name="departmentId" required>${departmentOptions}</select></label><label>Email address<input name="email" type="email" required placeholder="name@srm.edu.in" /></label></div><div class="two-fields"><label>Specialization <span class="optional">Optional</span><input name="specialization" maxlength="220" placeholder="Research area" /></label><label>Office <span class="optional">Optional</span><input name="office" maxlength="100" placeholder="A-412" /></label></div><button class="button button-dark" type="submit">Add faculty profile <span>→</span></button></form></article></section></div>`;
    wirePortalNav('[data-official-tab]');
    wireOfficialActions();
  }

  function wireOfficialActions() {
    const refresh = () => initOfficialPortal(true);
    const noticeForm = $('#notice-form');
    const eventForm = $('#event-form');
    const facultyForm = $('#faculty-form');
    [
      [noticeForm, '/api/notices', 'Notice published.'],
      [eventForm, '/api/events', 'Event published.'],
      [facultyForm, '/api/faculty', 'Faculty profile added.']
    ].forEach(([form, endpoint, success]) => {
      if (!form) return;
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const button = $('button[type="submit"]', form);
        withButton(button, async () => {
          const body = Object.fromEntries(new FormData(form));
          body.isPinned = Boolean($('input[name="isPinned"]', form)?.checked);
          await api(endpoint, { method: 'POST', body: JSON.stringify(body) });
          form.reset();
          showToast(success);
          setTimeout(refresh, 300);
        }).catch((error) => showToast(error.message, true));
      });
    });
    $$('[data-save-application]').forEach((button) => button.addEventListener('click', () => {
      const row = button.closest('[data-application-row]');
      withButton(button, async () => {
        await api(`/api/applications/${row.dataset.applicationRow}`, { method: 'PATCH', body: JSON.stringify({ status: $('[data-application-status]', row).value }) });
        showToast('Application status updated.');
        setTimeout(refresh, 250);
      }).catch((error) => showToast(error.message, true));
    }));
    $$('[data-save-student]').forEach((button) => button.addEventListener('click', () => {
      const row = button.closest('[data-student-row]');
      withButton(button, async () => {
        await api(`/api/students/${row.dataset.studentRow}`, { method: 'PATCH', body: JSON.stringify({ semester: Number($('[data-student-semester]', row).value), isActive: $('[data-student-active]', row).value === 'true' }) });
        showToast('Student record updated.');
        setTimeout(refresh, 250);
      }).catch((error) => showToast(error.message, true));
    }));
  }

  async function initOfficialPortal(isRefresh = false) {
    if (!$('#official-dashboard')) return;
    try {
      const { user } = await api('/api/auth/me');
      if (user.role === 'student') { window.location.replace('portal.html'); return; }
      const [dashboard, applications, students, departments] = await Promise.all([
        api('/api/official/dashboard'), api('/api/applications'), api('/api/students'), api('/api/departments')
      ]);
      renderOfficialDashboard(user, dashboard, applications, students, departments);
      if (isRefresh) window.location.hash = window.location.hash || '#overview';
    } catch (error) {
      if (error.message.includes('sign in') || error.message.includes('permission') || error.message.includes('unavailable')) window.location.replace('login.html');
      else { $('#official-dashboard').innerHTML = `<div class="dashboard-loading">${escapeHtml(error.message)}</div>`; showToast(error.message, true); }
    }
  }

  function initPortalChrome() {
    $$('.sidebar-toggle').forEach((button) => button.addEventListener('click', () => $('.portal-sidebar')?.classList.toggle('open')));
    $$('[data-logout]').forEach((button) => button.addEventListener('click', async () => {
      try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* Sign out locally even if the server is unavailable. */ }
      window.location.assign('login.html');
    }));
  }

  setYear();
  initNav();
  dateLabel();
  initLandingPage();
  initLogin();
  initRegister();
  initApplication();
  initPortalChrome();
  initStudentPortal();
  initOfficialPortal();
})();
