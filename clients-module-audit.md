# Clients Module Audit, by side (server, mobile, website)

Date: 3 Dec 2026. Read-only audit: no code was changed. Every finding was checked against the code in all three projects:

- **Server:** `CRM/server/src/modules/clients` (plus `leads`, `utils`)
- **Mobile:** `crm-mobile/src` (clients screens, `ClientParts.jsx`, `clientApi.js`, `clientContacts.js`)
- **Website:** `CRM/client/src/modules/clients` (plus `routes/index.jsx`)

Nothing was run on a device or in a browser. ESLint and the two client self-checks were run on mobile.

When one problem needs changes on more than one side, each side lists only its own part. The **Ref** column points back to the IDs in the first audit (C1, H1, M1…).

---

## Summary

| Side | Critical | High | Medium | Low | Total |
|---|---|---|---|---|---|
| Server | 1 | 1 | 2 | 7 | **11** |
| Mobile | 0 | 2 | 10 | 9 | **21** |
| Website | 0 | 2 | 3 | 4 | **9** |
| **All** | **1** | **5** | **15** | **20** | **41** |

These 41 side-level items come from the 24 original findings. Some findings need work on more than one side, so they appear once per side.

---

## Fix order, step by step (all sides)

1. **S1** (server): block or archive deletes of clients that have linked records.
2. **WB2** (website): remove the false "linked records will be archived" text.
3. **MB3** (mobile): remove the trash icon from list rows and show the server's reason when a delete is refused.
4. **MB1 + WB1** (mobile + website): send `null` for cleared Phone, GST and PAN on edit.
5. **S2** (server): limit client reads to sales staff, managers and up, or users with a grant. Send won-lead notifications only to those people.
6. **MB4 + WB3** (mobile + website): guard the client screens and routes with the same rule.
7. **MB2** (mobile): add a "New" button to the Clients list.
8. **MB5** (mobile): add the status control on the detail screen, or delete the dead handler.
9. **MB6 + WB4 + S10** (all sides): make one rule for who can deactivate and who can see inactive clients.
10. **S4** (server): handle duplicate emails, and reuse the inactive client created for a lead.
11. **S3, then MB7 + WB5**: return stats split by status, then fix the numbers on both apps.
12. **MB10, MB11, MB8, MB9, MB12** (mobile): not-found state, meeting pre-fill, form errors, discard prompt, export controls.
13. All Low items, in any order.

---

## 1. Server: `CRM/server`

### Critical

#### S1. Deleting a client is permanent and leaves linked records without a client (Ref C1)
- **Where:** `modules/clients/client.service.js:132-138`, `client.repository.js` `deleteById`. The client is linked from `invoice.model.js:41`, `payment.model.js:13`, `quotation.model.js:21`, `project.model.js:280`, `meeting.model.js:96` and `lead.model.js:80`.
- **Problem:** `remove()` calls `findByIdAndDelete` without checking anything. Nothing archives or updates the records that point to the client.
- **Impact:** Invoices, payments and quotations lose their customer for good. Reports by client break, and won leads point to a client that no longer exists. It can't be undone.
- **Fix steps:**
  1. In `remove()`, count the invoices, payments, quotations, projects and meetings where `client = id`.
  2. If any exist, throw `ApiError.conflict('Client has N invoices, … Mark it inactive instead.')`.
  3. Better long term: soft delete (a `deletedAt` field or an `archived` status) and filter archived clients out of the list.
  4. When a delete is allowed, clear `lead.convertedToClient` on the leads that point to it.
  5. Add a test: deleting a client that has an invoice returns 409.

### High

#### S2. Every employee can read client records, and won-lead notifications reach all staff (Ref H3)
- **Where:** `modules/clients/client.routes.js:19-38`, `modules/leads/lead.service.js:418-431`, `modules/clients/client.service.js:80-92`
- **Problem:**
  - `GET /clients`, `/clients/:id` and `/clients/stats` allow the employee role with no further check. The leads routes use `requireEmployeeGrant`; the client routes don't.
  - Both places that send `lead_converted` notify every active user, with a `/clients/:id` link.
- **Impact:** Employees outside sales can read client email, phone, GST, PAN and address. The apps' hidden menu item is the only barrier.
- **Fix steps:**
  1. Add middleware that applies the web sidebar's rule. An employee gets through only if their department is sales, or their `readOnlyModules` includes `clients`.
  2. Apply it to every client read route (`/`, `/:id`, `/stats`).
  3. In both `lead_converted` senders, send only to managers and up plus employees who pass that rule.
  4. Add tests: a non-sales employee gets 403, and a sales employee gets 200.

### Medium

#### S3. Per-venture counts in the stats ignore status (Ref M3)
- **Where:** `client.service.js:140-157`, `client.repository.js:85-89`
- **Problem:** `countByBrand` counts every client. That includes the inactive client created automatically for each lead, and an `unassigned` bucket.
- **Impact:** Both apps show venture counts that don't match their active-only lists. The "Ventures" and "Retention" numbers are wrong.
- **Fix steps:**
  1. Group by both venture and status.
  2. Return `byBrand` for active clients only, plus a separate `byBrandAll` field so existing callers keep working. Or accept `?status=` on `/stats`.
  3. Leave `unassigned` out of venture counts, or return it as its own field.

#### S4. Two clients can share an email, and leads find their client by email (Ref M9)
- **Where:** `client.service.js:10` (`create`), `client.service.js:116` (`update`), `modules/leads/lead.service.js:103`, `:290`, `:496`
- **Problem:** Only the GST number is checked for duplicates. Every lead already creates an inactive client, so creating a client by hand for someone who is already a lead makes a second record with the same email. When the lead is won, whichever record the database returns first gets activated.
- **Impact:** Duplicate customers, with meetings and invoices split between them.
- **Fix steps:**
  1. On create and update, lowercase the email and look it up.
  2. If an **active** client has that email, return 409 with the existing client's ID.
  3. If an **inactive** client created for a lead has it, update and reactivate that record instead of creating a new one.
  4. Once existing duplicates are cleaned up, add a unique index on email (ignoring case).

### Low

#### S5. Changing the venture on edit keeps the old venture code in the client ID (Ref L1)
- **Where:** `client.validation.js` (`updateClientSchema.brand`), `client.service.js:116`, `utils/generateClientId.js`
- **Fix steps:**
  1. In `update()`, reject a venture change on a client that already has an ID, or generate a new ID when the venture changes.
  2. Document the rule for both apps.

#### S6. Client ID generation isn't safe when two clients are created at once (Ref L11)
- **Where:** `utils/generateClientId.js`
- **Problem:** It reads the highest number and adds 1. Two creates at the same moment get the same ID, and the second fails with a raw "Duplicate value for field: clientId".
- **Fix steps:**
  1. Keep a counter per venture and year, incremented in one database step (`findOneAndUpdate` with `$inc` and `upsert`).
  2. Or, as a stopgap, retry once on a duplicate-key error.

#### S7. The page-size limit and the sort option are inconsistent (Ref L5)
- **Where:** `client.validation.js` (`clientsQuerySchema`: `limit` up to 500), `utils/pagination.js:1-13` (caps at 100), `client.controller.js:6-7` (passes `sort`, but `paginate` reads `sortBy` and `sortOrder`)
- **Fix steps:**
  1. Set the validation maximum to 100, or raise the cap. Make them agree.
  2. Pass `sortBy` and `sortOrder` through, or remove `sort` from the schema.

#### S8. The welcome email always goes out on create (Ref L7)
- **Where:** `client.service.js:40-45`
- **Fix steps:**
  1. Add an optional `sendWelcome` field (default `true`) to `createClientSchema`.
  2. Skip `sendClientOnboardingEmail` when it is `false`.

#### S9. There is no way to add a note after a client is created (Ref L6)
- **Where:** `client.routes.js` (no notes route). Notes are only written in `create()`.
- **Fix steps:**
  1. Add `POST /clients/:id/notes`, open to managers and up and blocked for read-only users, accepting `{ text }` up to 2000 characters.
  2. Add the note and return the client with note authors filled in.

#### S10. "Inactive clients are for super admins only" is enforced only in the apps (Ref M2)
- **Where:** `client.routes.js:28-33`, `client.repository.js:47-49`
- **Problem:** Any role can request `GET /clients?status=inactive`.
- **Fix steps:**
  1. Decide the rule: should admins and managers see inactive clients?
  2. If not, force `status=active` for anyone below super admin in `list`.

#### S11. GSTIN and PAN aren't checked against each other (Ref L10)
- **Where:** `client.validation.js` (create and update schemas)
- **Fix steps:**
  1. Add a check: when both are given, characters 3-12 of the GSTIN must equal the PAN.
  2. Optionally check the GST state code (01–38).

---

## 2. Mobile: `crm-mobile`

### High

#### MB1. Clearing Phone, GST or PAN on edit is ignored, but reported as saved (Ref H1)
- **Where:** `src/utils/clients.js:16-18`, `src/app/(staff)/clients/new.jsx:82-93`
- **Problem:** `clientBody` sends `undefined` for empty fields. Sending the request as JSON drops `undefined` fields, so the server never sees the change, and the success toast still shows.
- **Fix steps:**
  1. Give `clientBody(f, { editing })` an option: when editing, send `null` for empty phone, GST and PAN.
  2. Pass `{ editing }` from `save()` in `new.jsx`.
  3. Add cases to `clients.check.js`: on edit an empty GST gives `null`; on create it gives `undefined`.
  4. Check by hand: clear the GST, save, reopen; the field stays empty.

#### MB2. No "Add client" button once the list has any clients (Ref H2)
- **Where:** `src/app/(staff)/clients/index.jsx:76-92`, `:161-164`
- **Problem:** The header shows only "Save to contacts" (admins), and managers see nothing. "Add client" appears only on the empty list, or as a quick action after searching in More.
- **Fix steps:**
  1. In `PageHeader`'s `right` slot, add a "New" button for `can.manage`, copied from `leads/index.jsx:103-110`.
  2. Turn "Save to contacts" into an icon button beside it, admins only.

### Medium

#### MB3. Delete sits on every list row and says nothing about linked records (Ref C1, mobile part)
- **Where:** `src/app/(staff)/clients/index.jsx:180`, `:209-224`, `src/components/ClientParts.jsx:114`, `src/app/(staff)/clients/[id].jsx:271-299`
- **Fix steps:**
  1. Stop passing `onDelete` to `ClientRow` in the list. Keep delete on the detail screen only.
  2. After S1 is done, show the server's 409 message (with counts) in the toast. `runAction` already shows `apiError().message`.
  3. Offer "Mark inactive" next to Delete (see MB5).

#### MB4. Client screens have no access guard, and notifications open them (Ref H3, mobile part)
- **Where:** `src/app/(staff)/clients/index.jsx`, `[id].jsx`, `src/utils/notificationRoute.js:10`, `src/utils/access.js:22`
- **Fix steps:**
  1. On the clients screens, show a "No access" empty state when `canOpenPath(me, '/clients')` is false.
  2. In `notificationRoute`, open Client links only for users who pass that check, and send everyone else to the notifications list.
  3. The real fix is on the server (S2). This only stops screens that would fail anyway.

#### MB5. Status can't be changed from the detail screen, and a dead handler breaks lint (Ref M1)
- **Where:** `src/app/(staff)/clients/[id].jsx:94-101`
- **Problem:** `setStatus` uses `update` and `u`, which are never declared, so ESLint reports 2 `no-undef` errors. Nothing calls it today; wiring it up as it is would crash the screen.
- **Fix steps:**
  1. Import `useUpdateClientMutation` and declare `const [update, u] = useUpdateClientMutation()`.
  2. For `can.manage`, show Active and Inactive chips under the status badge that call `setStatus`. Confirm before deactivating.
  3. Or, if this isn't wanted, delete `setStatus`.
  4. Run ESLint on the file to confirm it's clean.

#### MB6. Admins and managers can deactivate a client and then lose it (Ref M2)
- **Where:** `src/app/(staff)/clients/new.jsx:162-173`, `src/app/(staff)/clients/index.jsx:40`, `:124-136`
- **Fix steps:**
  1. Follow the rule chosen in S10.
  2. If only super admins see inactive clients, show the Account Status chips only to super admins.
  3. Otherwise, show the Active/Inactive filter to everyone allowed to change status.

#### MB7. Venture counts and headline numbers mix statuses (Ref M3, mobile part)
- **Where:** `src/app/(staff)/clients/index.jsx:65`, `:94-108`, `:137-141`
- **Fix steps:**
  1. After S3 is done, give `VentureChips` the counts that match the selected status.
  2. Rename "Retention" to "Active share", or remove it.
  3. Count only real ventures in "Ventures" (leave out `unassigned`).

#### MB8. The Save button greys out without saying why (Ref M4)
- **Where:** `src/app/(staff)/clients/new.jsx:74-80`, `:117-122`, `:258-263`
- **Fix steps:**
  1. Keep the button enabled (except while saving).
  2. On tap, check venture, the 2-character minimums, email, GST and PAN, and show inline errors.
  3. Scroll to the first field with an error.

#### MB9. Unsaved changes are lost on Cancel or swipe-down (Ref M5)
- **Where:** `src/app/(staff)/clients/new.jsx:107-115`
- **Fix steps:**
  1. Reuse the discard prompt from `leads/new.jsx` when the form differs from how it started.
  2. Apply it to Cancel, the Android back button and swipe-down.

#### MB10. A deleted or invalid client shows "Check your connection" (Ref M6)
- **Where:** `src/app/(staff)/clients/[id].jsx:315-322`, `src/app/(staff)/clients/new.jsx:284-288`
- **Fix steps:**
  1. Pass `gone={[400, 403, 404].includes(error?.status) && 'This client is gone'}` to `DashboardState`.
  2. Pass `onBack={() => backTo('/clients')}`, as `projects/[id].jsx:207` does.

#### MB11. "Schedule meeting" may not show the client it was opened from (Ref M7)
- **Where:** `src/app/(staff)/clients/[id].jsx:193-206`, `src/app/(staff)/meetings/new.jsx:127-135`
- **Problem:** The meeting form loads only the newest 100 clients of any status. An older client isn't shown as selected, and the venture isn't filled in.
- **Fix steps:**
  1. In `meetings/new.jsx`, when `?client=` is set, fetch that client with `useGetClientByIdQuery` and add it to the picker options.
  2. Limit the picker to active clients and use server search instead of a fixed 100.

#### MB12. "Save to contacts" copies client data off the CRM with no controls (Ref M8)
- **Where:** `src/app/(staff)/clients/save-contacts.jsx`, `src/services/clientContacts.js:21-29`, `:57`, `app.json` (contacts permission text)
- **Fix steps:**
  1. At the top of the screen, send anyone who isn't an admin back (`isAdmin(me)`).
  2. Load active clients only (`status: 'active'`).
  3. Optionally record each export on the server.
  4. Change the `app.json` permission text from "tap Download" to "Save to contacts".
  5. Mention the export in the privacy policy.

### Low

#### MB13. The venture can be changed on edit (Ref L1, mobile part)
- **Where:** `src/app/(staff)/clients/new.jsx:117-118`
- **Fix steps:** When `editing`, show the venture read-only (as the invoice form locks its client), or follow the rule chosen in S5.

#### MB14. The delete dialog briefly shows "undefined", and its wording differs from the detail screen (Ref L2)
- **Where:** `src/app/(staff)/clients/index.jsx:212`, `:222`, `src/app/(staff)/clients/[id].jsx:284`
- **Fix steps:**
  1. Keep the last client's name in a ref so the message stays correct while the dialog fades out.
  2. Use one title and message on both screens.

#### MB15. Client data never refreshes on its own (Ref L3)
- **Where:** `src/hooks/useLiveUpdates.js:117`
- **Fix steps:** Add `Client: ['Client']` to the `LIVE` map so that `lead_converted` refreshes the list, its numbers and the detail.

#### MB16. Cancel can land on Attendance (Ref L4)
- **Where:** `src/components/AttendanceParts.jsx:23`, `:53`
- **Fix steps:**
  1. Add a `fallback` option to `SheetHeader`.
  2. Pass `/clients` from `clients/new.jsx` and `save-contacts.jsx`.

#### MB17. Loading all clients assumes 500 per request (the server caps at 100) (Ref L5, mobile part)
- **Where:** `src/services/clientContacts.js:20-29`
- **Fix steps:** Use `limit: 100` (or whatever S7 settles on) and correct the comment.

#### MB18. Notes are read-only, and the detail screen shows no related records (Ref L6, mobile part)
- **Where:** `src/app/(staff)/clients/[id].jsx:241-269`
- **Fix steps:**
  1. After S9 is done, add a note box under "Notes & activity".
  2. Add links to this client's projects, quotations, invoices and meetings.

#### MB19. The form doesn't say a welcome email will be sent (Ref L7, mobile part)
- **Where:** `src/app/(staff)/clients/new.jsx:142-152`
- **Fix steps:** Add a `hint` under the email field ("A welcome email with the client ID is sent here"), plus the option once S8 exists.

#### MB20. The app's phone and email checks are looser than the server's (Ref L8)
- **Where:** `src/utils/clients.js:6`, `src/app/(staff)/clients/new.jsx:153-161`
- **Fix steps:**
  1. Check the phone with `isValidPhoneNumber(v, 'IN')` from `libphonenumber-js` (already installed).
  2. Use an email rule that matches the server's (`z.string().email()`).
  3. Add cases to `clients.check.js`.

#### MB21. Code cleanup (Ref L9)
- **Where:** `src/constants/index.js:95`, `:125` (`BRANDS` and `LEAD_BRANDS` are identical); edit lives at `clients/new?id=`; `isAdmin` and `runAction` are imported through `utils/attendance`; there are two different local `Field` components; delete is implemented twice.
- **Fix steps:**
  1. Keep one venture list.
  2. Import from `@/utils/actions`.
  3. Share one delete dialog.
  4. Add test cases for `clientAccess`.

---

## 3. Website: `CRM/client`

### High

#### WB1. Clearing Phone, GST or PAN on edit is ignored, but reported as saved (Ref H1, website part)
- **Where:** `src/modules/clients/components/ClientForm.jsx:136-155`
- **Problem:** The payload sends `undefined` for empty fields, the same bug as mobile. The server keeps the old values.
- **Fix steps:**
  1. When `isEditing`, send `phone: data.phone || null`, and the same for `gstNumber` and `panNumber`.
  2. Check by hand: clear the GST, save, reload; the field stays empty.

#### WB2. The delete dialog says linked records will be archived, which isn't true (Ref C1, website part)
- **Where:** `src/modules/clients/pages/ClientDetail.jsx:537-538` (also check the list dialog, `ClientList.jsx:355-356`)
- **Problem:** "All linked records will be archived." The server archives nothing (see S1).
- **Impact:** Super admins delete believing invoices and projects are safe.
- **Fix steps:**
  1. Now: change the text to say the delete is permanent and that linked invoices, payments and projects will lose their client.
  2. After S1: show the server's 409 reason and offer "Mark inactive".
  3. Consider removing delete from table rows (`ClientTable.jsx:213`, `:403`) and keeping it on the detail page.

### Medium

#### WB3. The client routes are open to every employee (Ref H3, website part)
- **Where:** `src/routes/index.jsx:95`, `:97`, `src/routes/ProtectedRoute.jsx`
- **Problem:** `/clients` and `/clients/:id` let any employee in. The sales-only rule lives only in the sidebar, so a URL or a notification opens client details.
- **Fix steps:**
  1. Add a check to `ProtectedRoute` that applies the sidebar rule (sales department, or a `clients` grant).
  2. Apply it to both client routes.
  3. The real boundary is the server (S2).

#### WB4. Admins and managers can deactivate a client and then lose it (Ref M2, website part)
- **Where:** `ClientForm.jsx:254-258` (status field), `ClientDetail.jsx:140-153` (quick status selector), `ClientList.jsx:28`, `:60`, `:73`, `ClientFilters.jsx:54` (only super admins see the status filter)
- **Fix steps:**
  1. Follow the rule chosen in S10.
  2. Either show the status filter to everyone who can change status, or limit the status controls to super admins.
  3. Confirm before deactivating.

#### WB5. The client headline numbers are wrong (Ref M3, website part)
- **Where:** `src/modules/clients/pages/ClientList.jsx:125-150`, `:264`
- **Problem:**
  - `activeCount = stats.active || totalCount`: with 0 active clients it shows the total as "Active" and 100% "Retention".
  - "Active Ventures" counts every venture with any client.
  - The venture tab counts include inactive clients.
- **Fix steps:**
  1. Use `stats.active ?? 0`.
  2. After S3 is done, use the active-only venture counts for the tabs and for "Active Ventures".
  3. Rename "Client Retention", or work out real retention.

### Low

#### WB6. The venture can be changed on edit (Ref L1, website part)
- **Where:** `ClientForm.jsx:203-208`
- **Fix steps:** Disable the venture select when `isEditing`, or follow the rule chosen in S5.

#### WB7. The form doesn't say a welcome email will be sent (Ref L7, website part)
- **Where:** `ClientForm.jsx` (email field)
- **Fix steps:** Add helper text under the email field, plus the option once S8 exists.

#### WB8. Unsaved changes are lost when leaving the form (Ref M5, website part)
- **Where:** `ClientForm.jsx` (no `isDirty` or navigation guard)
- **Fix steps:** Use react-hook-form's `formState.isDirty` with React Router's `useBlocker`, plus a `beforeunload` handler.

#### WB9. Notes are read-only after creation (Ref L6, website part)
- **Where:** `ClientDetail.jsx:483-530`
- **Fix steps:** After S9 is done, add a note box to the notes card.

---

## Cross-reference: original finding → side items

| Ref | Server | Mobile | Website |
|---|---|---|---|
| C1 Delete leaves linked records without a client | S1 | MB3 | WB2 |
| H1 Cleared fields ignored | — | MB1 | WB1 |
| H2 No Add button on the list | — | MB2 | — (web has "Add Client") |
| H3 Non-sales staff can read clients | S2 | MB4 | WB3 |
| M1 Status control missing / dead code | — | MB5 | — (web has a selector) |
| M2 Deactivate, then lose the client | S10 | MB6 | WB4 |
| M3 Counts mix statuses | S3 | MB7 | WB5 |
| M4 Save disabled without a reason | — | MB8 | — (web shows errors on submit) |
| M5 No discard prompt | — | MB9 | WB8 |
| M6 Not-found shown as a connection error | — | MB10 | — (web shows "does not exist") |
| M7 Meeting pre-fill | — | MB11 | not checked |
| M8 Contacts export controls | — | MB12 | — (mobile-only feature) |
| M9 Duplicate emails | S4 | — | — |
| L1 Venture change keeps the old ID | S5 | MB13 | WB6 |
| L2 Delete dialog glitch and wording | — | MB14 | — |
| L3 No live refresh | — | MB15 | not checked |
| L4 Cancel goes to Attendance | — | MB16 | — |
| L5 Page size and sort mismatch | S7 | MB17 | — |
| L6 Notes read-only | S9 | MB18 | WB9 |
| L7 Welcome email not disclosed | S8 | MB19 | WB7 |
| L8 Weaker app-side checks | — | MB20 | — (web checks phone and email) |
| L9 Code cleanup | — | MB21 | — |
| L10 GSTIN/PAN not cross-checked | S11 | — | — |
| L11 Client ID collision | S6 | — | — |

**Not checked:** on the website, live socket refresh for clients and how its meeting modal pre-fills the client. Nothing was run in a browser or on a device.
