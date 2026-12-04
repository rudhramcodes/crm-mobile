import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSelector } from 'react-redux';
import { ChevronRight, FileBarChart } from 'lucide-react-native';
import { Avatar, BarList, Button, Card, Chip, DashboardState, KpiTile, PageHeader, Pressable, ProgressBar, Screen, Section, Text, usePullRefresh } from '@/components';
import { useTheme } from '@/constants/theme';
import { usePersonLabel } from '@/hooks/usePersonLabel';
import { useGetTaskDashboardQuery } from '@/services/taskApi';
import { cn } from '@/utils/cn';

const ADMIN_LIKE = ['super_admin', 'admin', 'hr'];
const DAY = 86400000;
const startOfDay = (offset = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); return new Date(d.getTime() + offset * DAY); };

// Task dashboard: open, overdue, deadlines, reviews and who is carrying what, for me, my team or the company.
// Every number opens the tasks behind it.
export default function TaskDashboard() {
  const theme = useTheme();
  const me = useSelector((s) => s.auth.user);
  const { label, teams } = usePersonLabel();
  const adminLike = ADMIN_LIKE.includes(me.role);
  const ledTeams = adminLike ? teams : teams.filter((t) => String(t.lead?._id) === String(me._id));
  const [scope, setScope] = useState(null); // null: the server picks (company / my team / mine)
  const [team, setTeam] = useState(null);
  const q = useGetTaskDashboardQuery({ scope: scope || undefined, team: scope === 'team' && team ? team : undefined });
  const refreshControl = usePullRefresh(q.refetch);
  // Same as the report: read only off objects that always exist, so an odd response shows the error state, never crashes.
  const raw = q.data;
  const d = raw?.kpis && raw.alerts && Array.isArray(raw.days)
    ? { ...raw, workload: Array.isArray(raw.workload) ? raw.workload.filter((w) => w?.user?._id) : [], teams: Array.isArray(raw.teams) ? raw.teams : [] }
    : null;
  const bad = !!raw && !d;
  const current = scope || d?.scope;

  const scopes = [
    { value: 'me', label: 'Mine' },
    ledTeams.length && { value: 'team', label: adminLike ? 'By team' : ledTeams.length > 1 ? 'My teams' : 'My team' },
    adminLike && { value: 'all', label: 'Company' },
  ].filter(Boolean);

  // The list behind a number shows the same people the number counts: me, the picked team (or all my teams), or everyone.
  const teamIds = d?.team ? [d.team._id] : ledTeams.map((t) => t._id);
  const base = current === 'me' ? { involves: me._id } : current === 'team' && teamIds.length ? { team: teamIds.join(',') } : {};
  const open = (title, params) => router.push({ pathname: '/tasks/filtered', params: { title, q: JSON.stringify({ ...base, ...params }) } });
  const iso = (offset, endOfDay) => new Date(startOfDay(offset).getTime() - (endOfDay ? 1 : 0)).toISOString();

  const k = d?.kpis;
  const alerts = d && [
    d.alerts.overdue && { key: 'overdue', text: `${d.alerts.overdue} overdue`, onPress: () => open('Overdue', { open: 'true', dueDateTo: iso(0, true) }) },
    d.alerts.lateReviews && { key: 'late', text: `${d.alerts.lateReviews} ${d.alerts.lateReviews === 1 ? 'review is' : 'reviews are'} running late`, onPress: () => open('In review', { status: 'review' }) },
    d.alerts.stuck && { key: 'stuck', text: `${d.alerts.stuck} untouched for 3+ days`, onPress: () => open('Oldest untouched', { open: 'true', sort: 'updatedAt' }) },
    d.alerts.unassigned && { key: 'none', text: `${d.alerts.unassigned} without an owner` },
  ].filter(Boolean);
  const busiest = Math.max(1, ...(d?.workload || []).map((w) => w.open));

  return (
    <Screen scroll className="gap-5 pt-2" refreshControl={refreshControl}>
      <PageHeader caption="TASKS" title="Dashboard" fallback="/tasks" right={<Button title="Report" icon={FileBarChart} size="sm" variant="secondary" onPress={() => router.push('/tasks/report')} />} />
      {scopes.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5" contentContainerClassName="gap-2 px-5">
          {scopes.map((s) => <Chip key={s.value} label={s.label} active={current === s.value} onPress={() => { setScope(s.value); if (s.value === 'team' && adminLike && !team) setTeam(ledTeams[0]?._id); }} />)}
        </ScrollView>
      )}
      {current === 'team' && (adminLike || ledTeams.length > 1) && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5" contentContainerClassName="gap-2 px-5">
          {!adminLike && <Chip label="All my teams" active={!team} onPress={() => setTeam(null)} />}
          {ledTeams.map((t) => <Chip key={t._id} label={t.name} active={team === t._id} onPress={() => setTeam(t._id)} />)}
        </ScrollView>
      )}

      {!d || q.isError ? <DashboardState isLoading={!bad && q.isLoading} isError={q.isError || bad} refetch={q.refetch} /> : (
        <>
          {!!d.team && <Text className="-mt-2 text-sm text-muted">{d.team.name} · their work, plus work they gave others</Text>}
          {current === 'me' && <Text className="-mt-2 text-sm text-muted">Your work, plus work you gave others</Text>}
          <View className="gap-3">
            <View className="flex-row gap-3">
              <KpiTile label="Overdue" value={k.overdue} alert={k.overdue > 0} sub="Past due, not done" onPress={() => open('Overdue', { open: 'true', dueDateTo: iso(0, true) })} />
              <KpiTile label="Due today" value={k.dueToday} sub={`${k.dueWeek} in the next 7 days`} onPress={() => open('Due today', { open: 'true', dueDateFrom: iso(0), dueDateTo: iso(1, true) })} />
            </View>
            <View className="flex-row gap-3">
              <KpiTile label="Open" value={k.open} sub="Not done yet" onPress={() => open('Open', { open: 'true' })} />
              <KpiTile label="Waiting on you" value={k.toReview} sub="To review" onPress={() => open('To review', { status: 'review', reviewer: me._id, involves: undefined, team: undefined })} />
            </View>
            <View className="flex-row gap-3">
              <KpiTile label="Done this week" value={k.doneWeek} sub="Last 7 days" onPress={() => open('Done this week', { doneSince: iso(-6) })} />
              <KpiTile label="On time" value={k.onTimePct ?? '–'} suffix={k.onTimePct == null ? undefined : '%'} sub="Of this week's done" />
            </View>
          </View>

          {!!alerts.length && (
            <Section title="Needs attention">
              <View className="gap-1">
                {alerts.map((a) => (
                  <Pressable key={a.key} onPress={a.onPress} disabled={!a.onPress} accessibilityRole={a.onPress ? 'button' : undefined} className="min-h-11 flex-row items-center gap-3 py-1">
                    <View className="h-2 w-2 rounded-full bg-danger" />
                    <Text className="flex-1">{a.text}</Text>
                    {!!a.onPress && <ChevronRight size={18} color={theme.muted} />}
                  </Pressable>
                ))}
              </View>
            </Section>
          )}

          <Section title="Next 7 days" sub="Open tasks by deadline">
            <View className="flex-row gap-1.5">
              {d.days.map((x, i) => {
                const day = new Date(`${x.date}T00:00:00`);
                return (
                  <Pressable
                    key={x.date}
                    onPress={() => open(i ? day.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' }) : 'Due today', { open: 'true', dueDateFrom: iso(i), dueDateTo: iso(i + 1, true) })}
                    accessibilityLabel={`${day.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}, ${x.count} due`}
                    className={cn('flex-1 items-center gap-1 rounded-2xl py-2.5', i ? 'bg-surface-2' : 'bg-ink')}
                  >
                    <Text className={cn('text-xs', i ? 'text-muted' : 'text-bg')}>{day.toLocaleDateString('en-IN', { weekday: 'narrow' })}</Text>
                    <Text className={cn('font-body-semibold tabular-nums', i ? '' : 'text-bg')}>{x.count}</Text>
                    <Text className={cn('text-xs tabular-nums', i ? 'text-muted' : 'text-bg')}>{day.getDate()}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Section>

          {current !== 'me' && !!d.workload.length && (
            <Section title="Who has what" sub="Open tasks per person, most overdue first. Tap, then long-press tasks to move them">
              <View className="gap-3">
                {d.workload.map((w) => (
                  <Pressable
                    key={w.user._id}
                    onPress={() => open(w.user.name, { assignedTo: w.user._id, open: 'true' })}
                    accessibilityLabel={`${label(w.user)}, ${w.open} open, ${w.overdue} overdue`}
                    className="gap-1.5"
                  >
                    <View className="flex-row items-center gap-2">
                      <Avatar name={w.user.name} uri={w.user.avatar} size={24} />
                      <Text numberOfLines={1} className="flex-1 text-sm">{label(w.user)}</Text>
                      <Text className={cn('text-sm tabular-nums', w.overdue ? 'font-body-semibold text-danger' : 'font-body-semibold')}>
                        {w.open} open{w.overdue ? ` · ${w.overdue} late` : ''}
                      </Text>
                    </View>
                    <ProgressBar pct={(w.open / busiest) * 100} size="lg" />
                  </Pressable>
                ))}
              </View>
            </Section>
          )}

          {!!d.teams.length && (
            <Section title="Teams" sub="Open · overdue · done this week">
              <BarList rows={d.teams.map((t) => ({ key: t._id, label: t.name, value: t.open, display: `${t.open} · ${t.overdue} late · ${t.doneWeek} done` }))} />
            </Section>
          )}

          {!k.open && !k.doneWeek && (
            <Card className="p-4"><Text className="text-sm text-muted">Nothing open here. New work shows up as soon as it is assigned.</Text></Card>
          )}
        </>
      )}
    </Screen>
  );
}
