// Self-check for the user form helpers: `node src/utils/users.check.js`
import assert from 'node:assert/strict';
import { isStaffRole, moneyInput, personLabel, personTag, userBody, userForm, userFormError } from './users.js';

assert.equal(isStaffRole('team_lead'), true);
assert.equal(isStaffRole('super_admin'), false);
assert.equal(isStaffRole('client'), false);

const f = { ...userForm(), name: ' Asha ', email: ' asha@x.com ', password: 'Secret123', dateOfJoining: '2026-11-02', ifscCode: ' hdfc0001 ', designation: ' ' };
assert.equal(userFormError(f, false), '');
assert.equal(userFormError({ ...f, password: 'secret123' }, false), 'Password must include uppercase, lowercase, and a number');
assert.equal(userFormError({ ...f, password: '' }, true), ''); // no password on edit
assert.equal(userFormError({ ...f, dateOfJoining: '' }, false), 'Date of joining is required for staff');
assert.equal(userFormError({ ...f, role: 'client', dateOfJoining: '' }, false), '');

const created = userBody({ ...f, officeLocation: 'Surat' }, { editing: false, payroll: true });
assert.equal(created.officeLocation, 'Surat');
assert.equal(userBody(f, { editing: false }).officeLocation, null);
assert.equal(userBody({ ...f, role: 'client', officeLocation: 'Surat' }, { editing: false }).officeLocation, null);
assert.equal(created.name, 'Asha');
assert.equal(created.password, 'Secret123');
assert.equal(created.isActive, undefined);
assert.equal(created.designation, null);
assert.equal(created.monthlyGrossSalary, undefined); // empty box: no salary sent, never 0
assert.equal(created.ifscCode, 'HDFC0001');

const edited = userBody({ ...f, isActive: false }, { editing: true, payroll: false });
assert.equal(edited.password, undefined);
assert.equal(edited.isActive, false);
assert.equal(edited.monthlyGrossSalary, undefined);

// Salary typos (H1): the box keeps one decimal point, and anything unreadable blocks saving instead of becoming ₹0.
assert.equal(moneyInput('35,000.505'), '35000.50');
assert.equal(moneyInput('35000..'), '35000.');
assert.equal(moneyInput('35.000.5'), '35.00');
assert.equal(userFormError({ ...f, monthlyGrossSalary: '.' }, false), 'Enter a valid monthly salary');
const paid = { ...f, monthlyGrossSalary: '35000', bankName: 'HDFC' };
assert.equal(userFormError({ ...paid, monthlyGrossSalary: '' }, true, paid), 'Enter the monthly salary (0 to remove it)');
assert.equal(userFormError({ ...paid, monthlyGrossSalary: '0' }, true, paid), '');
// Pay goes only when a pay field changed, and then as a whole set.
const phoneOnly = userBody({ ...paid, phone: '98765' }, { editing: true, payroll: true, initial: paid });
assert.equal('monthlyGrossSalary' in phoneOnly || 'bankName' in phoneOnly, false);
const bankCleared = userBody({ ...paid, bankName: '' }, { editing: true, payroll: true, initial: paid });
assert.equal(bankCleared.bankName, null);
assert.equal(bankCleared.monthlyGrossSalary, 35000);
assert.equal(userBody({ ...f, role: 'client' }, { editing: false, payroll: true }).dateOfJoining, undefined);

const u = userForm({ name: 'B', isActive: false, profile: { dateOfJoining: '2026-01-05T00:00:00.000Z' }, compensation: { monthlyGrossSalary: 0 } });
assert.equal(u.isActive, false);
assert.equal(u.monthlyGrossSalary, '0');
assert.match(u.dateOfJoining, /^2026-01-0[45]$/); // local-time date, as on the web
console.log('users.check: ok');

// personTag / personLabel
const teams = [
  { _id: 't1', name: 'IT Department', lead: { _id: 'faizal', role: 'super_admin' }, members: [{ _id: 'faizal', role: 'super_admin' }, { _id: 'ashif', role: 'employee' }] },
  { _id: 't2', name: 'Aghori', lead: { _id: 'niyati' }, members: [{ _id: 'niyati', role: 'team_lead' }] },
];
assert.equal(personLabel({ _id: 'faizal', name: 'Faizal Shaikh', role: 'super_admin' }, teams), 'Faizal Shaikh (TL · IT Department)');
assert.equal(personLabel({ _id: 'niyati', name: 'Niyati Thakar' }, teams), 'Niyati Thakar (TL · Aghori)');
assert.equal(personLabel({ _id: 'p', name: 'Prashant Kanvinde', role: 'hr' }, teams), 'Prashant Kanvinde (HR)');
assert.equal(personTag({ _id: 'ashif', name: 'Ashif' }, teams), 'IT Department'); // role from the team list
assert.equal(personLabel({ _id: 'x', name: 'New Joinee', role: 'employee' }, teams), 'New Joinee');
console.log('personTag: ok');
