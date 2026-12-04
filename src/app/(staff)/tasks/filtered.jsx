import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ListTodo } from 'lucide-react-native';
import { BulkBar, DashboardState, EmptyState, ListView, PageHeader, Screen, Text, backTo, usePullRefresh } from '@/components';
import { useGetTasksQuery } from '@/services/taskApi';

// ?q= is a JSON object of task filters. Anything else (a mangled or hand-typed link) is null, never a crash.
const parseFilters = (raw) => {
  if (raw == null || raw === '') return {};
  try {
    const f = JSON.parse(raw);
    return f && typeof f === 'object' && !Array.isArray(f) ? f : null;
  } catch {
    return null;
  }
};

// The tasks behind one dashboard number: ?title=Overdue&q={"open":"true","dueDateTo":"…"}.
// The server already limits it to what this person may see. Long-press to pick tasks and move them to someone with room.
export default function FilteredTasks() {
  const { title, q: raw } = useLocalSearchParams();
  // A bad link lists nothing: unfiltered tasks under a title like "Overdue" would be wrong.
  const filters = parseFilters(typeof raw === 'string' ? raw : undefined);
  const q = useGetTasksQuery({ page: 1, limit: 100, sort: 'dueDate', ...filters }, { skip: !filters });
  const refreshControl = usePullRefresh(q.refetch);
  const tasks = Array.isArray(q.data?.data) ? q.data.data : [];
  const total = q.data?.pagination?.total ?? tasks.length;
  const [selected, setSelected] = useState([]);
  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return (
    <Screen scroll className="gap-4 pt-2" refreshControl={filters ? refreshControl : undefined}>
      <PageHeader caption="TASKS" title={(typeof title === 'string' && title) || 'Tasks'} fallback="/tasks/dashboard" />
      {!filters ? <DashboardState gone="This link doesn't work" onBack={() => backTo('/tasks/dashboard')} />
        : q.isLoading || q.isError ? <DashboardState isLoading={q.isLoading} isError={q.isError} refetch={q.refetch} /> : tasks.length ? (
          <>
            <Text className="text-sm text-muted tabular-nums">{total > tasks.length ? `First ${tasks.length} of ${total}` : `${total} ${total === 1 ? 'task' : 'tasks'}`}</Text>
            {!!selected.length && <BulkBar tasks={tasks} selected={selected} onClear={() => setSelected([])} />}
            <ListView tasks={tasks} selecting={!!selected.length} selected={selected} onToggle={toggle} />
          </>
        ) : <EmptyState icon={ListTodo} title="Nothing here" message="No tasks match right now." />}
    </Screen>
  );
}
