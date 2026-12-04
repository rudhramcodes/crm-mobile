import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ListTodo } from 'lucide-react-native';
import { BulkBar, DashboardState, EmptyState, ListView, PageHeader, Screen, Text, usePullRefresh } from '@/components';
import { useGetTasksQuery } from '@/services/taskApi';

// The tasks behind one dashboard number: ?title=Overdue&q={"open":"true","dueDateTo":"…"}.
// The server already limits it to what this person may see. Long-press to pick tasks and move them to someone with room.
export default function FilteredTasks() {
  const { title, q: raw } = useLocalSearchParams();
  const q = useGetTasksQuery({ page: 1, limit: 100, sort: 'dueDate', ...JSON.parse(raw || '{}') });
  const refreshControl = usePullRefresh(q.refetch);
  const tasks = q.data?.data || [];
  const total = q.data?.pagination?.total ?? tasks.length;
  const [selected, setSelected] = useState([]);
  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return (
    <Screen scroll className="gap-4 pt-2" refreshControl={refreshControl}>
      <PageHeader caption="TASKS" title={title || 'Tasks'} fallback="/tasks/dashboard" />
      {q.isLoading || q.isError ? <DashboardState isLoading={q.isLoading} isError={q.isError} refetch={q.refetch} /> : tasks.length ? (
        <>
          <Text className="text-sm text-muted tabular-nums">{total > tasks.length ? `First ${tasks.length} of ${total}` : `${total} ${total === 1 ? 'task' : 'tasks'}`}</Text>
          {!!selected.length && <BulkBar tasks={tasks} selected={selected} onClear={() => setSelected([])} />}
          <ListView tasks={tasks} selecting={!!selected.length} selected={selected} onToggle={toggle} />
        </>
      ) : <EmptyState icon={ListTodo} title="Nothing here" message="No tasks match right now." />}
    </Screen>
  );
}
