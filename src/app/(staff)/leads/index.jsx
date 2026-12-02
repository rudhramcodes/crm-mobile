import {
  Button,
  DashboardState,
  EmptyState,
  Input,
  LeadBulkBar,
  LeadFilters,
  LeadRow,
  MiniStats,
  PageHeader,
  Pager,
  Pressable,
  Screen,
  Text,
  VentureChips,
  usePullRefresh,
} from "@/components";
import { useTheme } from "@/constants/theme";
import { usePage, usePageNav } from "@/hooks/usePaged";
import { useGetLeadStatsQuery, useGetLeadsQuery } from "@/services/leadApi";
import { canWriteModule } from "@/utils/access";
import { cleanParams } from "@/utils/leads";
import { FlashList } from "@shopify/flash-list";
import { LEAD_BRANDS } from "@/constants";
import { router, useLocalSearchParams } from "expo-router";
import {
  CheckSquare,
  Plus,
  Search,
  SlidersHorizontal,
  Users,
} from "lucide-react-native";
import { useRef, useState } from "react";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { View } from "react-native";
import { useSelector } from "react-redux";

const EMPTY = { status: "", source: "", brand: "" };
const LIMIT = 20; // per page from the server, with Previous / Next under the list (same as Clients)

// Leads pipeline: a server-paged list with search, filters, stage stats and bulk select.
export default function Leads() {
  const theme = useTheme();
  const me = useSelector((s) => s.auth.user);
  const canWrite = canWriteModule(me, "leads");
  // ?brand= (a venture dashboard's "Total leads" tile) opens the list on that venture.
  const params = useLocalSearchParams();
  const [f, setF] = useState(() => ({
    ...EMPTY,
    brand: LEAD_BRANDS.some((b) => b.value === params.brand) ? params.brand : "",
  }));
  const [showFilters, setShowFilters] = useState(false);
  const { typed, setTyped, search, setSearch } = useDebouncedSearch();
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState([]);

  const listRef = useRef(null);
  const filters = cleanParams({ search, ...f });
  const [page, setPage] = usePage(JSON.stringify(filters));
  const q = useGetLeadsQuery({ ...filters, page, limit: LIMIT });
  // Same filters as the list, except stage: the tiles are the stage breakdown, so a stage filter would empty them.
  const statsQ = useGetLeadStatsQuery(cleanParams({ search, brand: f.brand, source: f.source }));
  const stats = statsQ.data?.data;
  const refreshControl = usePullRefresh(() => Promise.all([q.refetch(), statsQ.refetch()]));
  const leads = q.data?.data || [];
  const meta = q.data?.pagination;
  const total = meta?.total ?? leads.length;
  const goTo = usePageNav(listRef, page, setPage, meta?.pages);
  const active = [f.status, f.source].filter(Boolean).length; // venture has its own row
  const filtered = !!(search || active || f.brand);
  // Bulk actions only ever see leads on screen: ids that a refresh or page change removed drop out here.
  const shownSelected = selected.filter((id) => leads.some((l) => l._id === id));

  // A new filter hides rows, so drop the selection.
  const set = (patch) => {
    setF((x) => ({ ...x, ...patch }));
    setSelected([]);
  };
  const toggle = (id) => {
    setSelecting(true);
    setSelected((s) =>
      s.includes(id) ? s.filter((x) => x !== id) : [...s, id],
    );
  };
  const clear = () => {
    setSelecting(false);
    setSelected([]);
  };
  const reset = () => {
    setF(EMPTY);
    setTyped("");
    setSearch("");
    clear();
  };

  const header = (
    <View className="gap-4 pb-4 pt-2">
      <PageHeader
        caption={`${total} ${total === 1 ? "LEAD" : "LEADS"}`}
        title="Leads"
        fallback="/more"
        right={
          canWrite ? (
            <Button
              title="New"
              icon={Plus}
              size="sm"
              onPress={() => router.push("/leads/new")}
            />
          ) : null
        }
      />

      {!!stats && (
        <MiniStats
          items={[
            { label: "New", value: stats.new || 0 },
            {
              label: "Pipeline",
              value:
                (stats.meeting_scheduled || 0) + (stats.proposal_sent || 0),
            },
            { label: "Won", value: stats.won || 0 },
            {
              label: "Win rate",
              value: `${stats.total ? Math.round(((stats.won || 0) / stats.total) * 100) : 0}%`,
            },
          ]}
        />
      )}

      <View className="flex-row items-start gap-2">
        <Input
          className="flex-1"
          value={typed}
          onChangeText={(v) => {
            setTyped(v);
            setSelected([]);
          }}
          onSubmitEditing={() => setSearch(typed.trim())}
          placeholder="Search name, email, phone, client ID"
          accessibilityLabel="Search leads"
          returnKeyType="search"
          autoCorrect={false}
          right={
            <Pressable
              onPress={() => setSearch(typed.trim())}
              accessibilityLabel="Search"
              className="h-11 w-11 items-center justify-center"
            >
              <Search size={18} color={theme.muted} />
            </Pressable>
          }
        />
        <Pressable
          onPress={() => setShowFilters((s) => !s)}
          accessibilityLabel={`Filters${active ? `, ${active} on` : ""}`}
          accessibilityState={{ expanded: showFilters }}
          className={
            showFilters || active
              ? "h-[52px] w-[52px] items-center justify-center rounded-2xl bg-ink"
              : "h-[52px] w-[52px] items-center justify-center rounded-2xl bg-surface-2"
          }
        >
          <SlidersHorizontal
            size={20}
            color={showFilters || active ? theme.bg : theme.ink}
          />
        </Pressable>
      </View>
      {showFilters && <LeadFilters f={f} set={set} />}
      <VentureChips value={f.brand} onChange={(brand) => set({ brand })} />

      {canWrite && !!leads.length && (
        <Button
          title={selecting ? "Cancel" : "Select"}
          icon={CheckSquare}
          size="sm"
          variant="secondary"
          onPress={() => (selecting ? clear() : setSelecting(true))}
        />
      )}
      {selecting && !!leads.length && (
        <LeadBulkBar
          leads={leads}
          selected={shownSelected}
          onSelect={setSelected}
          onClear={clear}
        />
      )}
    </View>
  );

  const empty =
    q.isLoading || q.isError ? (
      <DashboardState isLoading={q.isLoading} isError={q.isError} refetch={q.refetch} />
    ) : (
      <EmptyState
        icon={Users}
        title={filtered ? "No leads match" : "No leads yet"}
        message={
          filtered
            ? "Try another search or clear the filters."
            : canWrite
              ? "Add the first one."
              : "New leads will show up here."
        }
        actionTitle={filtered ? "Clear filters" : canWrite ? "New lead" : undefined}
        onAction={filtered ? reset : () => router.push("/leads/new")}
      />
    );

  return (
    <Screen className="px-0">
      <FlashList
        ref={listRef}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        data={leads}
        extraData={{ selecting, selected }}
        keyExtractor={(l) => l._id}
        renderItem={({ item }) => (
          <View className={q.isFetching ? "pb-2 opacity-50" : "pb-2"}>
            <LeadRow
              lead={item}
              selecting={selecting}
              selected={selected.includes(item._id)}
              onToggleSelect={canWrite ? toggle : undefined}
            />
          </View>
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={
          leads.length ? (
            <View className="gap-2">
              {canWrite && (
                <Text className="text-xs text-muted">Long-press a lead to select several.</Text>
              )}
              {q.isError ? (
                <Button title="Couldn't load this page. Try again" variant="ghost" size="sm" onPress={q.refetch} />
              ) : (
                <Pager
                  page={page}
                  pages={meta?.pages}
                  total={total}
                  limit={LIMIT}
                  loading={q.isFetching}
                  onChange={(p) => {
                    setSelected([]); // bulk actions stay on the page they were picked on
                    goTo(p);
                  }}
                />
              )}
            </View>
          ) : null
        }
        refreshControl={refreshControl}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
      />
    </Screen>
  );
}
