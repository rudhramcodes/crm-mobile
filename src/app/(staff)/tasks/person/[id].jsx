import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Avatar, ColumnChart, DashboardState, KpiTile, PageHeader, Screen, Section, Text, usePullRefresh } from '@/components';
import { usePersonLabel } from '@/hooks/usePersonLabel';
import { useGetTaskScorecardQuery } from '@/services/taskApi';import { formatSpan } from '@/utils/formatters';

const dash = (v) => (v == null ? '–' : v);
const weekOf = (w) => new Date(w.start).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

// One person's last 8 weeks: tasks done on time vs late each week, and their totals for those weeks.
export default function PersonScorecard() {
  const { id } = useLocalSearchParams();
  const { label } = usePersonLabel();
  const q = useGetTaskScorecardQuery(id);
  const refreshControl = usePullRefresh(q.refetch);
  // Same as the report: read only off objects that always exist, so an odd response shows the error state.
  const raw = q.data || {};
  const d = Array.isArray(raw.weeks) && raw.user ? raw : null;
  const bad = !!q.data && !d;
  const t = raw.total || {};
  return (
    <Screen scroll className="gap-5 pt-2" refreshControl={refreshControl}>
      <PageHeader caption="SCORECARD" title={(d && d.user.name) || 'Person'} fallback="/tasks/report" />
      {!d || q.isError ? <DashboardState isLoading={!bad && q.isLoading} isError={q.isError || bad} refetch={q.refetch} /> : (
        <>
          <View className="-mt-2 flex-row items-center gap-3">
            <Avatar name={d.user.name} uri={d.user.avatar} size={32} />
            <Text className="flex-1 text-sm text-muted" numberOfLines={1}>{label(d.user)} · last 8 weeks</Text>
          </View>
          <View className="gap-3">
            <View className="flex-row gap-3">
              <KpiTile label="Done" value={t.done} sub={`${t.assigned} given to them`} />
              <KpiTile label="On time" value={dash(t.onTimePct)} suffix={t.onTimePct == null ? undefined : '%'} sub={t.late ? `${t.late} late, ${t.avgDelayDays}d on average` : 'None late'} alert={t.onTimePct != null && t.onTimePct < 70} />
            </View>
            <View className="flex-row gap-3">
              <KpiTile label="Hours" value={t.hoursLogged} suffix="h" sub={`of ${t.hoursEstimated}h estimated`} />
              <KpiTile label="Open now" value={t.open} sub={`${t.overdue} overdue`} alert={t.overdue > 0} />
            </View>
            {!!t.reviews && <KpiTile label="Reviews" value={formatSpan(t.avgReviewHours * 60)} sub={`Average time to review ${t.reviews} ${t.reviews === 1 ? 'task' : 'tasks'}`} />}
          </View>
          <Section title="Week by week" sub="Done on time and late. Tap a week">
            <ColumnChart
              data={d.weeks.map((w) => ({ ...w, key: String(w.start), label: weekOf(w) }))}
              series={[{ key: 'onTime', label: 'On time', slot: 0 }, { key: 'late', label: 'Late', slot: 1 }]}
              value={(w, s) => w[s.key]}
              title={(w) => `Week of ${w.label} · ${w.assigned} given`}
            />
          </Section>
        </>
      )}
    </Screen>
  );
}
