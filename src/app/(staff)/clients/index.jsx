import {
  Button,
  Chip,
  clientAccess,
  ClientRow,
  DashboardState,
  EmptyState,
  Input,
  MiniStats,
  PageHeader,
  Pager,
  Screen,
  usePullRefresh,
  VentureChips,
} from "@/components";
import { CLIENT_STATUS } from "@/constants";
import { useTheme } from "@/constants/theme";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { usePage, usePageNav } from "@/hooks/usePaged";
import {
  useGetClientsQuery,
  useGetClientStatsQuery,
} from "@/services/clientApi";
import { canOpenPath } from "@/utils/access";
import { isAdmin } from "@/utils/attendance";
import { cleanParams } from "@/utils/leads";
import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { Download, Lock, Search, UserCheck } from "lucide-react-native";
import { useRef, useState } from "react";
import { View } from "react-native";
import { useSelector } from "react-redux";

// Employees see clients only with a clients grant (the server refuses the rest), so a deep link says so plainly.
export default function Clients() {
  const me = useSelector((s) => s.auth.user);
  if (canOpenPath(me, "/clients")) return <ClientList />;
  return (
    <Screen scroll className="gap-5 pt-2">
      <PageHeader caption="CLIENTS" title="Clients" fallback="/more" />
      <EmptyState
        icon={Lock}
        title="No access to clients"
        message="Ask an admin to give you access to Clients."
      />
    </Screen>
  );
}

// Client directory: same as the web — active clients by default, search, venture switcher with counts, KPIs.
function ClientList() {
  const theme = useTheme();
  const me = useSelector((s) => s.auth.user);
  const can = clientAccess(me);
  const [status, setStatus] = useState("active");
  const [brand, setBrand] = useState("");
  const { typed, setTyped, search, setSearch } = useDebouncedSearch();

  // Search as you type, once typing pauses.

  // 20 per page from the server, with Previous / Next under the list.
  const LIMIT = 20;
  const listRef = useRef(null);
  // "deleted" is a super-admin view of soft-deleted clients, not a client status.
  const filters = cleanParams({
    search,
    brand,
    ...(status === "deleted" ? { deleted: "true" } : { status }),
  });
  const [page, setPage] = usePage(JSON.stringify(filters));
  const q = useGetClientsQuery({ ...filters, page, limit: LIMIT });
  const statsQ = useGetClientStatsQuery();
  const stats = statsQ.data?.data;
  const refreshControl = usePullRefresh(() => {
    statsQ.refetch();
    return q.refetch();
  });
  const clients = q.data?.data || [];
  const meta = q.data?.pagination;
  const total = meta?.total ?? clients.length;
  const goTo = usePageNav(listRef, page, setPage, meta?.pages);
  const filtered = !!(search || brand || status !== "active");
  const active = stats ? stats.active || 0 : 0;
  // With a venture picked, the stat cards describe that venture (byBrand / byBrandInactive hold its counts).
  const brandActive = stats?.byBrand?.[brand] ?? 0;
  const brandInactive = stats?.byBrandInactive?.[brand] ?? 0;
  const cardActive = brand ? brandActive : active;
  const cardTotal = brand ? brandActive + brandInactive : stats?.total || 0;
  // Venture chip counts follow the status filter, so a chip's number is what tapping it lists. No counts for Deleted.
  const ventureCounts =
    !stats || status === "deleted"
      ? undefined
      : status === "inactive"
        ? { "": stats.inactive || 0, ...stats.byBrandInactive }
        : { "": active, ...stats.byBrand };

  const reset = () => {
    setTyped("");
    setSearch("");
    setBrand("");
    setStatus("active");
  };

  const header = (
    <View className="gap-4 pb-4 pt-2">
      <PageHeader
        caption={`${total} ${total === 1 ? "CLIENT" : "CLIENTS"}`}
        title="Clients"
        fallback="/more"
        right={
          isAdmin(me) && (
            <Button
              title="Save to contacts"
              icon={Download}
              size="sm"
              variant="secondary"
              accessibilityLabel="Save client contacts to this phone"
              onPress={() => router.push("/clients/save-contacts")}
            />
          )
        }
      />

      {!!stats && (
        <MiniStats
          items={[
            { label: "Active", value: cardActive },
            // Share of client records that are active (most inactive ones are leads that weren't won).
            {
              label: "Active share",
              value: `${cardTotal ? Math.round((cardActive / cardTotal) * 100) : 0}%`,
            },
            // One venture: its inactive records. All: ventures with at least one active client (byBrand is active only).
            brand
              ? { label: "Inactive", value: brandInactive }
              : {
                  label: "Ventures",
                  value: Object.keys(stats.byBrand || {}).length,
                },
          ]}
        />
      )}

      <Input
        value={typed}
        onChangeText={setTyped}
        onSubmitEditing={() => setSearch(typed.trim())}
        placeholder="Search company, contact, email, GST"
        accessibilityLabel="Search clients"
        returnKeyType="search"
        autoCorrect={false}
        right={
          <View className="h-11 w-11 items-center justify-center">
            <Search size={18} color={theme.muted} />
          </View>
        }
      />
      {/* Inactive and deleted clients are visible to super admins only, as on the web. */}
      {me?.role === "super_admin" && (
        <View className="flex-row gap-2">
          {[...CLIENT_STATUS, { value: "deleted", label: "Deleted" }].map((s) => (
            <Chip
              key={s.value}
              label={s.label}
              active={status === s.value}
              onPress={() => setStatus(s.value)}
            />
          ))}
        </View>
      )}
      <VentureChips
        value={brand}
        onChange={setBrand}
        counts={ventureCounts}
      />
    </View>
  );

  const empty =
    q.isLoading || q.isError ? (
      <DashboardState
        isLoading={q.isLoading}
        isError={q.isError}
        refetch={q.refetch}
      />
    ) : (
      <EmptyState
        icon={UserCheck}
        title={filtered ? "No clients match" : "No clients yet"}
        message={
          filtered
            ? "Try another search or clear the filters."
            : "Create a client or convert a won lead."
        }
        actionTitle={
          filtered ? "Clear filters" : can.manage ? "Add client" : undefined
        }
        onAction={filtered ? reset : () => router.push("/clients/new")}
      />
    );

  return (
    <Screen className="px-0">
      <FlashList
        ref={listRef}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        data={clients}
        keyExtractor={(c) => c._id}
        renderItem={({ item }) => (
          <View className={q.isFetching ? "pb-2 opacity-50" : "pb-2"}>
            <ClientRow client={item} />
          </View>
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={
          q.isError && clients.length ? (
            <Button
              title="Couldn't load this page. Try again"
              variant="ghost"
              size="sm"
              onPress={q.refetch}
            />
          ) : (
            <Pager
              page={page}
              pages={meta?.pages}
              total={total}
              limit={LIMIT}
              loading={q.isFetching}
              onChange={goTo}
            />
          )
        }
        refreshControl={refreshControl}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
      />
    </Screen>
  );
}
