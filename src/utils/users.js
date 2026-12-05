// Pure user-form helpers (no React/RN imports, so users.check.js runs under plain node). Same rules as the web UserFormModal.

// Roles that get an employee profile (ID, designation, dates) and compensation; the server's STAFF_ROLES.
// "Surat Team"; 'none' is the admins' list of staff without a location.
export const teamName = (location) => (location === 'none' ? 'No location' : `${location} Team`);

export const isStaffRole = (role) => ['admin', 'team_lead', 'hr', 'employee'].includes(role);

// Stored date → "YYYY-MM-DD" in local time (the web's dateInput).
const dateInput = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export const userForm = (u) => ({
  name: u?.name || '',
  email: u?.email || '',
  password: '',
  role: u?.role || 'employee',
  phone: u?.phone || '',
  officeLocation: u?.officeLocation || '',
  isActive: u?.isActive !== false,
  designation: u?.profile?.designation || '',
  dateOfJoining: dateInput(u?.profile?.dateOfJoining),
  dateOfLeaving: dateInput(u?.profile?.dateOfLeaving),
  monthlyGrossSalary: u?.compensation?.monthlyGrossSalary != null ? String(u.compensation.monthlyGrossSalary) : '',
  salaryEffectiveFrom: dateInput(u?.compensation?.salaryEffectiveFrom),
  bankName: u?.compensation?.bankName || '',
  bankAccountNumber: u?.compensation?.bankAccountNumber || '',
  ifscCode: u?.compensation?.ifscCode || '',
});

// Salary box: digits and one decimal point with two decimals at most ("35,000.505" → "35000.50").
export const moneyInput = (v) => {
  const [whole, ...rest] = String(v).replace(/[^0-9.]/g, '').split('.');
  return rest.length ? `${whole}.${rest.join('').slice(0, 2)}` : whole;
};

// First validation message in the web's order, or ''. `initial` is the form as it opened (edit).
export const userFormError = (f, editing, initial) => {
  if (!f.name.trim()) return 'Name is required';
  if (!f.email.trim()) return 'Email is required';
  if (!editing) {
    if (!f.password) return 'Password is required';
    if (f.password.length < 8) return 'Password must be at least 8 characters';
    if (!/[A-Z]/.test(f.password) || !/[a-z]/.test(f.password) || !/[0-9]/.test(f.password)) {
      return 'Password must include uppercase, lowercase, and a number';
    }
  }
  if (isStaffRole(f.role) && !f.dateOfJoining) return 'Date of joining is required for staff';
  const salary = f.monthlyGrossSalary;
  if (salary !== '' && !Number.isFinite(Number(salary))) return 'Enter a valid monthly salary';
  if (editing && salary === '' && initial?.monthlyGrossSalary) return 'Enter the monthly salary (0 to remove it)';
  return '';
};

// Form → request body, as the web sends it. Password only on create (the update endpoint ignores it); isActive only on edit.
// Pay fields go only when one of them changed from `initial`, so editing a phone number can never touch someone's salary.
export const userBody = (f, { editing, payroll, initial }) => {
  const t = (v) => String(v || '').trim();
  const body = { name: t(f.name), email: t(f.email), role: f.role, phone: f.phone };
  body.officeLocation = f.role === 'client' ? null : f.officeLocation || null; // clients aren't in location teams
  if (!editing) body.password = f.password;
  if (editing) body.isActive = !!f.isActive;
  if (isStaffRole(f.role)) {
    body.designation = t(f.designation) || null;
    body.dateOfJoining = f.dateOfJoining;
    body.dateOfLeaving = f.dateOfLeaving || null;
    if (payroll) {
      const pay = {
        monthlyGrossSalary: f.monthlyGrossSalary === '' ? undefined : Number(f.monthlyGrossSalary),
        salaryEffectiveFrom: f.salaryEffectiveFrom || null,
        bankName: t(f.bankName) || null,
        bankAccountNumber: t(f.bankAccountNumber) || null,
        ifscCode: t(f.ifscCode).toUpperCase() || null,
      };
      // The whole set, not just the changed field: the server only writes pay when a salary or bank detail is present.
      if (Object.keys(pay).some((k) => f[k] !== initial?.[k])) {
        for (const [k, v] of Object.entries(pay)) if (v !== undefined) body[k] = v;
      }
    }
  }
  return body;
};

// Who someone is at work, from their role and the teams list: "TL · IT Department", "HR", "Admin", or their team's name.
// "Faizal Shaikh (TL · IT Department)" everywhere a name is shown, so anyone can tell who to ask.
const idStr = (x) => String(x?._id || x || '');
const ADMIN_LABEL = { super_admin: 'Super admin', admin: 'Admin' };
export const personTag = (u, teams = []) => {
  const id = idStr(u);
  if (!id) return '';
  const led = teams.filter((t) => idStr(t.lead) === id).map((t) => t.name);
  if (led.length) return `TL · ${led.join(', ')}`;
  const role = u?.role || teams.flatMap((t) => t.members || []).find((m) => idStr(m) === id)?.role;
  if (role === 'hr') return 'HR';
  if (ADMIN_LABEL[role]) return ADMIN_LABEL[role];
  if (role === 'team_lead') return 'Team Lead';
  return teams.filter((t) => (t.members || []).some((m) => idStr(m) === id)).map((t) => t.name).join(', ');
};
export const personLabel = (u, teams) => {
  const tag = personTag(u, teams);
  return tag ? `${u?.name || 'Someone'} (${tag})` : u?.name || '';
};
