import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSelector } from 'react-redux';
import { ChevronRight, Download, ListTodo } from 'lucide-react-native';
import { Avatar, Button, Card, Chip, DashboardState, EmptyState, KpiTile, PageHeader, Pressable, Screen, Section, Text, usePullRefresh } from '@/components';
import { useTheme } from '@/constants/theme';
import { usePersonLabel } from '@/hooks/usePersonLabel';
import { useGetTaskReportQuery } from '@/services/taskApi';
import { RANGES, rangeFor } from '@/utils/reports';
import { reportCsv, shareCsvText } from '@/utils/tasks';
import { cn } from '@/utils/cn';
import { formatSpan } from '@/utils/formatters';

const ADMIN_LIKE = ['super_admin', 'admin', 'hr'];
const PERIODS = RANGES.filter((r) => r.value !== 'all');
const dash = (v, unit = '') => (v == null ? '–' : `${v}${unit}`);

// Task report per person: assigned, done, on time, how late, review speed, hours vs estimate.
// Admins and HR: everyone or one team. A lead: their teams. Anyone else: their own row.
// The server decides who is in it; tapping a person opens their 8-week scorecard.
export default function TaskReport() {
  const theme = useTheme();
  const me = useSelector((s) => s.auth.user);
  const { label, teams } = usePersonLabel();
  const adminLike = ADMIN_LIKE.includes(me.role);
  const ledTeams = adminLike ? teams : teams.filter((t) => String(t.lead?._id) === String(me._id));
  const [range, setRange] = useState('30d');
  const [team, setTeam] = useState(null);
  const q = useGetTaskReportQuery({ ...rangeFor(range), ...(team ? { team } : {}) });
  const refreshControl = usePullRefresh(q.refetch);
  // Read rows only off an object that always exists: a missing or odd response shows the error state, never crashes.
  const data = q.data || {};
  const rows = Array.isArray(data.rows) ? data.rows : null;
  const t = data.total || {};
  const bad = !!q.data && !rows;
  const period = PERIODS.find((p) => p.value === range)?.label;

  const exportCsv = () => shareCsvText(
    reportCsv(rows.map((r) => ({ ...r, label: label(r.user) }))),
    `task-report-${rangeFor(range).from}-to-${rangeFor(range).to}.csv`,
    'Export task report',
  );

  return (
    <Screen scroll className="gap-5 pt-2" refreshControl={refreshControl}>
      <PageHeader caption="TASKS" title="Report" fallback="/tasks/dashboard" right={rows && rows.length ? <Button title="CSV" icon={Download} size="sm" variant="secondary" onPress={exportCsv} /> : undefined} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5" contentContainerClassName="gap-2 px-5">
        {PERIODS.map((p) => <Chip key={p.value} label={p.label} active={range === p.value} onPress={() => setRange(p.value)} />)}
      </ScrollView>
      {(adminLike || ledTeams.length > 1) && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5" contentContainerClassName="gap-2 px-5">
          <Chip label={adminLike ? 'Everyone' : 'All my teams'} active={!team} onPress={() => setTeam(null)} />
          {ledTeams.map((x) => <Chip key={x._id} label={x.name} active={team === x._id} onPress={() => setTeam(x._id)} />)}
        </ScrollView>
      )}

      {!rows || q.isError ? <DashboardState isLoading={!bad && (q.isLoading || q.isFetching)} isError={q.isError || bad} refetch={q.refetch} /> : (
        <View className={cn('gap-5', q.isFetching && 'opacity-50')}>
          <View className="gap-3">
            <View className="flex-row gap-3">
              <KpiTile label="Done" value={t.done} sub={`${t.assigned} assigned · ${period}`} />
              <KpiTile label="On time" value={dash(t.onTimePct)} suffix={t.onTimePct == null ? undefined : '%'} sub={t.late ? `${t.late} late` : 'None late'} alert={t.onTimePct != null && t.onTimePct < 70} />
            </View>
            <View className="flex-row gap-3">
              <KpiTile label="Late by" value={dash(t.avgDelayDays)} suffix={t.avgDelayDays == null ? undefined : 'd'} sub="Average, late ones" />
              <KpiTile label="Review" value={t.avgReviewHours == null ? '–' : formatSpan(t.avgReviewHours * 60)} sub={`Average of ${t.reviews}`} />
            </View>
            <View className="flex-row gap-3">
              <KpiTile label="Hours" value={t.hoursLogged} suffix="h" sub={`of ${t.hoursEstimated}h estimated`} />
              <KpiTile label="Open now" value={t.open} sub={`${t.overdue} overdue`} alert={t.overdue > 0} />
            </View>
          </View>

          <Section title="People" sub="Their own tasks. Tap for the 8-week trend">
            {rows.length ? (
              <View className="gap-2">
                {rows.map((r) => (
                  <Pressable
                    key={r.user._id}
                    onPress={() => router.push(`/tasks/person/${r.user._id}`)}
                    accessibilityLabel={`${label(r.user)}: ${r.done} done, ${dash(r.onTimePct, '%')} on time, ${r.overdue} overdue`}
                  >
                    <Card className="gap-2 p-4">
                      <View className="flex-row items-center gap-3">
                        <Avatar name={r.user.name} uri={r.user.avatar} size={28} />
                        <Text numberOfLines={1} className="flex-1 font-body-semibold">{label(r.user)}</Text>
                        <ChevronRight size={18} color={theme.muted} />
                      </View>
                      <View className="flex-row flex-wrap gap-x-4 gap-y-1">
                        <Stat value={`${r.done}/${r.assigned}`} label="done / given" />
                        <Stat value={dash(r.onTimePct, '%')} label="on time" bad={r.onTimePct != null && r.onTimePct < 70} />
                        {!!r.late && <Stat value={`${r.avgDelayDays}d`} label="avg late" bad />}
                        <Stat value={`${r.hoursLogged}/${r.hoursEstimated}h`} label="logged / est." />
                        {!!r.reviews && <Stat value={formatSpan(r.avgReviewHours * 60)} label={`review (${r.reviews})`} />}
                        <Stat value={r.open} label={r.overdue ? `open · ${r.overdue} overdue` : 'open'} bad={r.overdue > 0} />
                      </View>
                    </Card>
                  </Pressable>
                ))}
              </View>
            ) : <EmptyState icon={ListTodo} title="Nothing yet" message="No tasks given, done or open for these people in this period." />}
          </Section>
        </View>
      )}
    </Screen>
  );
}

function Stat({ value, label, bad }) {
  return (
    <Text className="text-sm text-muted">
      <Text className={cn('font-body-semibold tabular-nums text-sm', bad && 'text-danger')}>{value}</Text> {label}
    </Text>
  );
}
