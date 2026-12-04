import { NAV_ITEMS } from '@/constants';
const PAYROLL_EMAILS = ['jaimishchhowala@rudhramenterprises.com'];

export const canWriteModule = (user, module) => Boolean(user) && !user.readOnlyModules?.includes(module);

// Same rule as the server: plain employees reach leads only through a read-only grant.
// HR gets what employees get (and the server adds attendance, teams and tasks on top).
const isStaffOnly = (user) => ['employee', 'hr'].includes(user?.role);

export const canReadLeads = (user) => Boolean(user) && (!isStaffOnly(user) || !!user.readOnlyModules?.includes('leads'));

export const canAccessPayroll = (user) => {
  if (!user) return false;
  if (user.role === 'super_admin' || user.canAccessPayroll === true) return true;
  return PAYROLL_EMAILS.includes(String(user.email || '').trim().toLowerCase());
};

const isSalesPerson = (user) => ['super_admin', 'admin', 'team_lead'].includes(user.role)
  || [user.department, user.profile?.department].some((d) => d?.toLowerCase() === 'sales');

// Same rules as the web sidebar: role, payroll access, and leads/clients only for sales (or read-only access).
export const canSeeNavItem = (user, item) => {
  if (!user || !(item.roles.includes(user.role) || (user.role === 'hr' && item.roles.includes('employee')))) return false;
  if (item.payrollOnly && !canAccessPayroll(user)) return false;
  if ((item.path === '/leads' || item.path === '/clients') && isStaffOnly(user) && !isSalesPerson(user)
    && !user.readOnlyModules?.includes(item.path.slice(1))) return false;
  return true;
};

// True when this user's More menu has the page, so a dashboard tile may link to it (e.g. managers can't open Invoices).
export const canOpenPath = (user, path) => NAV_ITEMS.some((i) => i.path === path && canSeeNavItem(user, i));

export const canUseQuickAction = (user, action) =>
  canSeeNavItem(user, { path: `/${action.module}`, roles: action.roles }) && canWriteModule(user, action.module);
