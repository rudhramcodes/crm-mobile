// Pure lead helpers (no React/RN imports, so leads.check.js runs under plain node).
import { parsePhoneNumberFromString } from 'libphonenumber-js';

export const LEAD_ASSIGNEE_EMAIL = 'palakgupta@rudhramenterprises.com';

// Bulk status is limited to the early stages (server schema).
export const BULK_STATUSES = ['new', 'contacted', 'meeting_scheduled', 'proposal_sent'];

// What a status change needs first. Same rules as the web app; the server enforces only "lost from new".
// none | won_final (won can't change) | contact_first (lost from new) | lost (ask a reason) | community (group check) | update
export const statusStep = (lead, next) => {
  if (!next || next === lead.status) return 'none';
  if (lead.status === 'won') return 'won_final'; // the server refuses: the client is active and welcomed
  if (next === 'lost') return lead.status === 'new' ? 'contact_first' : 'lost';
  if (lead.status === 'new' || next === 'contacted') return 'community';
  return 'update';
};

export const clientIdOf = (lead) => lead?.clientId || lead?.convertedToClient?.clientId || '';

// The server rejects empty strings for enum filters, so drop every empty value.
export const cleanParams = (p) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v != null));

// Parsed as Indian by default (the server validates phones as IN), so "09876 543210" and "+91 98765 43210"
// both become 919876543210. Anything unparseable falls back to its digits.
export const waLink = (phone) => {
  const parsed = parsePhoneNumberFromString(String(phone || ''), 'IN');
  return `https://wa.me/${parsed ? parsed.number.slice(1) : String(phone || '').replace(/\D/g, '')}`;
};
export const telLink = (phone) => `tel:${String(phone || '').replace(/[^\d+]/g, '')}`;
