import {
  Alert,
  Button,
  Chip,
  DashboardState,
  Input,
  Screen,
  SheetHeader,
  Text,
  VentureChips,
  backTo,
  showToast,
} from "@/components";
import { CLIENT_STATUS } from "@/constants";
import { useGetClientByIdQuery, useUpdateClientMutation } from "@/services/clientApi";
import { apiError } from "@/utils/apiError";
import { runAction } from "@/utils/attendance";
import { EMAIL, GSTIN, PAN, addressOf, clientBody } from "@/utils/clients";
import { getFieldError } from "@/utils/getFieldError";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Platform, View } from "react-native";

// A deleted client still holds its GST number. The server sends its id only to super admins, who get Restore.
const DELETED_GST = "A deleted client has this GST number";
const offerRestore = async (req) => {
  const e = await req.unwrap().catch((x) => x);
  if (e?.data?.message !== DELETED_GST) return;
  const deletedId = e.data.errors?.[0]?.deletedClientId;
  showToast({
    title: DELETED_GST,
    tone: "error",
    message: deletedId
      ? "Restore it instead of reusing its GST number."
      : "Ask a super admin to restore it.",
    action: deletedId
      ? { label: "Restore", onPress: () => router.replace(`/clients/${deletedId}`) }
      : undefined,
    duration: deletedId ? 8000 : undefined,
  });
};

function Field({ label, children }) {
  return (
    <View className="gap-1.5">
      <Text className="font-body-medium text-sm">{label}</Text>
      {children}
    </View>
  );
}

const initial = (c) => {
  const a = addressOf(c?.address);
  return {
    brand: c?.brand || "",
    companyName: c?.companyName || "",
    contactPerson: c?.contactPerson || "",
    email: c?.email || "",
    phone: c?.phone || "",
    status: c?.status || "active",
    gstNumber: c?.gstNumber || "",
    panNumber: c?.panNumber || "",
    street: a.street || "",
    city: a.city || "",
    state: a.state || "",
    pincode: a.pincode || "",
    country: a.country || "India",
  };
};

// Same fields, labels and rules as the web ClientForm. Edit only: clients are created from leads.
function ClientForm({ client }) {
  // The venture is fixed at creation (the client ID is coded from it); only an old client without one picks it on edit.
  const ventureFixed = !!client.brand;
  const [update, u] = useUpdateClientMutation();
  const [f, setF] = useState(() => initial(client));
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const { message, fieldErrors } = apiError(u.error);
  const err = (k) => getFieldError(fieldErrors, k);

  const email = f.email.trim();
  const gst = f.gstNumber.trim();
  const pan = f.panNumber.trim();
  const badEmail = !!email && !EMAIL.test(email);
  const badGst = !!gst && !GSTIN.test(gst);
  const badPan = !!pan && !PAN.test(pan);
  const ready =
    (ventureFixed || f.brand) &&
    f.companyName.trim().length >= 2 &&
    f.contactPerson.trim().length >= 2 &&
    EMAIL.test(email) &&
    !badGst &&
    !badPan;

  const save = async () => {
    const body = clientBody(f, { editing: true });
    const req = update({ id: client._id, ...body, brand: ventureFixed ? undefined : body.brand });
    const res = await runAction(req, "Client profile updated", "Couldn't update the client");
    if (!res) return offerRestore(req);
    backTo(`/clients/${client._id}`);
  };

  return (
    <>
      <SheetHeader title="Edit Client" sub={client.companyName} closeLabel="Cancel" />
      <Alert message={fieldErrors.length ? "" : message} />
      {!ventureFixed && (
        <Field label="Brand / Venture *">
          <VentureChips value={f.brand} onChange={set("brand")} noneLabel={null} />
          {!!err("brand") && (
            <Text className="text-sm text-danger">{err("brand")}</Text>
          )}
        </Field>
      )}
      <Input
        label="Company Name *"
        value={f.companyName}
        onChangeText={set("companyName")}
        placeholder="e.g. Acme Enterprises Ltd"
        autoCapitalize="words"
        maxLength={200}
        error={err("companyName")}
      />
      <Input
        label="Contact Person Name *"
        value={f.contactPerson}
        onChangeText={set("contactPerson")}
        placeholder="e.g. John Doe"
        autoCapitalize="words"
        autoComplete="name"
        maxLength={100}
        error={err("contactPerson")}
      />
      <Input
        label="Work Email Address *"
        value={f.email}
        onChangeText={set("email")}
        placeholder="john@company.com"
        keyboardType="email-address"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
        error={badEmail ? "Enter a valid email" : err("email")}
      />
      <Input
        label="Phone Number"
        value={f.phone}
        onChangeText={set("phone")}
        placeholder="98765 43210"
        keyboardType="phone-pad"
        autoComplete="tel"
        error={err("phone")}
      />
      <Field label="Account Status">
        <View className="flex-row gap-2">
          {CLIENT_STATUS.map((s) => (
            <Chip
              key={s.value}
              label={s.label}
              active={f.status === s.value}
              onPress={() => set("status")(s.value)}
            />
          ))}
        </View>
      </Field>
      <Input
        label="GST Identification Number (GSTIN)"
        value={f.gstNumber}
        onChangeText={(v) => set("gstNumber")(v.toUpperCase())}
        placeholder="22AAAAA0000A1Z5"
        maxLength={15}
        autoCapitalize="characters"
        autoCorrect={false}
        hint="15-character alphanumeric GSTIN"
        error={
          badGst ? "Invalid GST number format (e.g. 22AAAAA0000A1Z5)" : err("gstNumber")
        }
      />
      <Input
        label="PAN Number"
        value={f.panNumber}
        onChangeText={(v) => set("panNumber")(v.toUpperCase())}
        placeholder="ABCDE1234F"
        maxLength={10}
        autoCapitalize="characters"
        autoCorrect={false}
        hint="10-character Permanent Account Number"
        error={
          badPan ? "Invalid PAN number format (e.g. ABCDE1234F)" : err("panNumber")
        }
      />

      <Text className="text-caption text-muted">REGISTERED ADDRESS</Text>
      <Input
        label="Street / Office Address"
        value={f.street}
        onChangeText={set("street")}
        placeholder="Suite, building number, street, locality"
        maxLength={1000}
        error={err("address.street")}
      />
      <Input
        label="City"
        value={f.city}
        onChangeText={set("city")}
        placeholder="e.g. Mumbai"
        autoCapitalize="words"
        maxLength={200}
        error={err("address.city")}
      />
      <Input
        label="State / Province"
        value={f.state}
        onChangeText={set("state")}
        placeholder="e.g. Maharashtra"
        autoCapitalize="words"
        maxLength={200}
        error={err("address.state")}
      />
      <Input
        label="Postal Code / PIN"
        value={f.pincode}
        onChangeText={set("pincode")}
        placeholder="e.g. 400001"
        keyboardType="number-pad"
        maxLength={100}
        error={err("address.pincode")}
      />
      <Input
        label="Country"
        value={f.country}
        onChangeText={set("country")}
        placeholder="India"
        autoCapitalize="words"
        maxLength={200}
        error={err("address.country")}
      />
      <Button
        title="Update Client Profile"
        loading={u.isLoading}
        disabled={!ready}
        onPress={save}
      />
    </>
  );
}

// Edit with ?id= (clients are created from leads, never here). Android shows modals full screen under the status bar, so it needs the top inset; iOS sheets don't.
export default function NewClient() {
  const { id } = useLocalSearchParams();
  const { data, error, isLoading, isError, refetch } = useGetClientByIdQuery(id, {
    skip: !id,
  });
  const client = data?.data?.client;
  return (
    <Screen
      scroll
      edges={Platform.OS === "android" ? ["top", "bottom"] : ["bottom"]}
      className="gap-5 pt-6"
    >
      {client && !client.isDeleted ? (
        <ClientForm key={client._id} client={client} />
      ) : (
        <DashboardState
          isLoading={isLoading}
          isError={isError || !isLoading}
          refetch={refetch}
          gone={
            !id
              ? "Clients are created from leads"
              : client?.isDeleted
                ? "This client was deleted"
                : [400, 403, 404].includes(error?.status) && "This client is gone"
          }
          onBack={() => backTo("/clients")}
        />
      )}
    </Screen>
  );
}
