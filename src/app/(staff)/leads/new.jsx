import {
  Alert,
  Avatar,
  Button,
  Chip,
  ConfirmDialog,
  DashboardState,
  Input,
  Screen,
  SheetHeader,
  Text,
  VentureChips,
  backTo,
  showToast,
} from "@/components";
import { LEAD_SOURCES } from "@/constants";
import {
  useCreateLeadMutation,
  useGetLeadByIdQuery,
  useUpdateLeadMutation,
} from "@/services/leadApi";
import { useGetUsersQuery } from "@/services/userApi";
import { apiError } from "@/utils/apiError";
import { runAction } from "@/utils/actions";
import { getFieldError } from "@/utils/getFieldError";
import { LEAD_ASSIGNEE_EMAIL } from "@/utils/leads";
import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import { isValidPhoneNumber } from "libphonenumber-js";
import { useState } from "react";
import { Platform, ScrollView, View } from "react-native";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DELETED_EMAIL = "A deleted lead has this email"; // the server's exact 409 message
const textArea = { height: 96, paddingTop: 14, textAlignVertical: "top" };

function Field({ label, children }) {
  return (
    <View className="gap-1.5">
      <Text className="font-body-medium text-sm">{label}</Text>
      {children}
    </View>
  );
}

const chipRow = (items) => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    className="-mx-5"
    contentContainerClassName="gap-2 px-5"
  >
    {items}
  </ScrollView>
);

// shortcut: every new lead goes to Palak Gupta, as on the web; swap for a UserPicker when sales grows.
// Edits keep the current assignee, so the lookup is skipped there and can't block saving.
function usePalak(skip) {
  const { data, isLoading, isError } = useGetUsersQuery(
    { limit: 100, search: LEAD_ASSIGNEE_EMAIL },
    { skip },
  );
  if (skip) return { user: undefined, isLoading: false, error: "" };
  const user = (data?.data?.users || []).find(
    (u) =>
      u.role !== "client" &&
      u.isActive !== false &&
      u.email?.toLowerCase() === LEAD_ASSIGNEE_EMAIL,
  );
  return {
    user,
    isLoading,
    error: isError
      ? "Couldn't load Palak Gupta. Try again."
      : !isLoading && !user
        ? "Palak Gupta's active account wasn't found."
        : "",
  };
}

// Same fields, labels and rules as the web LeadForm.
function LeadForm({ lead }) {
  const editing = !!lead;
  const palak = usePalak(editing);
  const [create, c] = useCreateLeadMutation();
  const [update, u] = useUpdateLeadMutation();
  const [name, setName] = useState(lead?.name || "");
  const [email, setEmail] = useState(lead?.email || "");
  const [phone, setPhone] = useState(lead?.phone || "");
  const [brand, setBrand] = useState(lead?.brand || "");
  const [company, setCompany] = useState(lead?.company || "");
  const [source, setSource] = useState(lead?.source || "other");
  // The stage isn't edited here: the lead page applies the community, lost and conversion rules.
  const status = lead?.status || "new";
  const [lostReason, setLostReason] = useState(lead?.lostReason || "");
  const [note, setNote] = useState("");
  const { message, fieldErrors } = apiError(c.error || u.error);
  const err = (k) => getFieldError(fieldErrors, k);
  const badEmail = !!email.trim() && !EMAIL.test(email.trim());
  // Same rule as the server (Indian numbers by default), so a bad number is caught before saving.
  const badPhone = !!phone.trim() && !isValidPhoneNumber(phone.trim(), "IN");
  // Server errors for fields with no input here (source, status, follow-up) still need to be seen.
  const SHOWN = ["name", "email", "phone", "company", "assignedTo", "lostReason", "notes"];
  const otherErrors = fieldErrors.filter((e) => !SHOWN.includes(e.field)).map((e) => e.message).join(" ");
  const ready =
    name.trim().length >= 2 &&
    EMAIL.test(email.trim()) &&
    phone.trim() &&
    !badPhone &&
    (editing || (brand && palak.user)) &&
    (status !== "lost" || lostReason.trim());

  // Ask before throwing typed input away (Cancel, Android back, iOS swipe-down).
  const dirty =
    name !== (lead?.name || "") ||
    email !== (lead?.email || "") ||
    phone !== (lead?.phone || "") ||
    company !== (lead?.company || "") ||
    (!editing && !!brand) ||
    source !== (lead?.source || "other") ||
    lostReason !== (lead?.lostReason || "") ||
    !!note.trim();
  const [leaving, setLeaving] = useState(null);
  const allowLeave = usePreventRemove(dirty, ({ repeat }) => setLeaving(() => repeat));

  const submit = async () => {
    const body = {
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      // The venture is fixed at creation: the client ID is coded from it.
      brand: editing ? undefined : brand,
      // An empty string clears the company on edit; undefined would keep the old one.
      company: editing ? company.trim() : company.trim() || undefined,
      source,
      assignedTo: editing ? undefined : palak.user?._id, // edits never reassign
      lostReason: status === "lost" ? lostReason.trim() : undefined,
    };
    if (editing) {
      if (
        await runAction(
          update({ id: lead?._id, ...body }),
          "Lead updated",
          "Couldn't update the lead",
        )
      ) {
        allowLeave();
        backTo(`/leads/${lead?._id}`);
      }
      return;
    }
    const req = create({
      ...body,
      notes: note.trim() ? [{ text: note.trim() }] : undefined,
    });
    const res = await runAction(req, "Lead created", "Couldn't create the lead");
    const id = res?.data?.lead?._id;
    if (res) allowLeave();
    if (id) return router.replace(`/leads/${id}`);
    if (res) return backTo("/leads");
    // A deleted lead still holds this email. The server sends its id only to admins, who get Restore.
    const e = await req.unwrap().catch((x) => x);
    if (e?.data?.message !== DELETED_EMAIL) return;
    const deletedId = e.data.errors?.[0]?.deletedLeadId;
    showToast({
      title: DELETED_EMAIL,
      tone: "error",
      message: deletedId
        ? "Restore it instead of creating a new one."
        : "Ask an admin to restore it.",
      action: deletedId
        ? {
            label: "Restore",
            onPress: () => {
              allowLeave();
              router.replace(`/leads/${deletedId}`);
            },
          }
        : undefined,
      duration: deletedId ? 8000 : undefined,
    });
  };
  return (
    <>
      <ConfirmDialog
        visible={!!leaving}
        title="Discard changes?"
        message={editing ? "Your edits to this lead won't be saved." : "This lead won't be created."}
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        onCancel={() => setLeaving(null)}
        onConfirm={() => {
          const repeat = leaving;
          setLeaving(null);
          allowLeave();
          repeat();
        }}
      />
      <SheetHeader
        title={editing ? "Edit Lead" : "Create New Lead"}
        sub={
          editing
            ? lead?.name
            : "Record a new prospective client or business inquiry in your pipeline"
        }
        closeLabel="Cancel"
      />
      <Alert message={fieldErrors.length ? otherErrors : message} />
      <Input
        label="Full Name *"
        value={name}
        onChangeText={setName}
        placeholder="e.g. John Doe"
        autoCapitalize="words"
        autoComplete="name"
        maxLength={200}
        error={err("name")}
      />
      <Input
        label="Email Address *"
        value={email}
        onChangeText={setEmail}
        placeholder="john@example.com"
        keyboardType="email-address"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
        error={badEmail ? "Enter a valid email" : err("email")}
      />
      <Input
        label="Phone Number *"
        value={phone}
        onChangeText={setPhone}
        placeholder="98765 43210"
        keyboardType="phone-pad"
        autoComplete="tel"
        error={badPhone ? "Enter a valid phone number" : err("phone")}
      />
      <Input
        label="Company / Organization"
        value={company}
        onChangeText={setCompany}
        placeholder="e.g. Acme Corp"
        autoCapitalize="words"
        maxLength={200}
        error={err("company")}
      />
      {!editing && (
        <Field label="Company Brand / Venture *">
          <VentureChips
            value={brand}
            onChange={setBrand}
            noneLabel={null}
          />
        </Field>
      )}

      <Field label="Lead Source">
        {chipRow(
          LEAD_SOURCES.map((s) => (
            <Chip
              key={s.value}
              label={s.label}
              active={source === s.value}
              onPress={() => setSource(s.value)}
            />
          )),
        )}
      </Field>
          <Field label="Assigned Representative">
        <View className="flex-row items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3">
          <Avatar
            name={editing ? lead.assignedTo?.name || "?" : palak.user?.name || "Palak Gupta"}
            uri={editing ? lead.assignedTo?.avatar : palak.user?.avatar}
            size={32}
          />
          <Text className="flex-1 font-body-medium">
            {editing
              ? lead.assignedTo?.name || "Unassigned"
              : palak.isLoading
                ? "Loading representative…"
                : palak.user?.name || "Palak Gupta"}
          </Text>
        </View>
        {!!(palak.error || err("assignedTo")) && (
          <Text className="text-sm text-danger">
            {palak.error || err("assignedTo")}
          </Text>
        )}
      </Field>

      {status === "lost" && (
        <Input
          label="Lost Reason *"
          value={lostReason}
          onChangeText={setLostReason}
          placeholder="Why was this opportunity lost? (e.g. Price too high, chosen competitor...)"
          multiline
          maxLength={500}
          style={textArea}
          error={err("lostReason")}
        />
      )}
      {!editing && (
        <Input
          label="Notes"
          value={note}
          onChangeText={setNote}
          placeholder="Add requirement notes, budget expectations, or discussion summaries..."
          multiline
          maxLength={2000}
          style={textArea}
          error={err("notes")}
        />
      )}
      <Button
        title={editing ? "Update Lead" : "Create Lead"}
        loading={c.isLoading || u.isLoading}
        disabled={!ready}
        onPress={submit}
      />
    </>
  );
}

// Create, or edit with ?id=. Android shows modals full screen under the status bar, so it needs the top inset; iOS sheets don't.
export default function NewLead() {
  const { id } = useLocalSearchParams();
  const { data, isLoading, isError, refetch } = useGetLeadByIdQuery(id, {
    skip: !id,
  });
  const lead = data?.data?.lead;
  return (
    <Screen
      scroll
      edges={Platform.OS === "android" ? ["top", "bottom"] : ["bottom"]}
      className="gap-5 pt-6"
    >
      {!id || lead ? (
        <LeadForm key={lead?._id || "new"} lead={lead} />
      ) : (
        <DashboardState
          isLoading={isLoading}
          isError={isError || !isLoading}
          refetch={refetch}
        />
      )}
    </Screen>
  );
}
