import { useState } from 'react';
import { View } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { ChevronRight, MapPin, Plus, UsersRound } from 'lucide-react-native';
import { Avatar, Button, Card, Chip, ConfirmDelete, DashboardState, EmptyState, Input, PageHeader, PeoplePicker, Pressable, Screen, Text, usePullRefresh, ZoomLink } from '@/components';
import { LOCATIONS } from '@/constants';
import { useTheme } from '@/constants/theme';
import { useDeleteTeamMutation, useGetTeamsQuery, useSaveTeamMutation } from '@/services/teamApi';
import { useGetUsersQuery, userApi } from '@/services/userApi';
import { isAdmin, runAction } from '@/utils/attendance';
import { usePersonLabel } from '@/hooks/usePersonLabel';
import { teamName } from '@/utils/users';

const EDITORS = ['super_admin', 'admin', 'team_lead', 'hr'];
const KINDS = [{ value: 'department', label: 'Department' }, { value: 'brand', label: 'Brand' }];

// One office: how many active staff have their location set to it. "none" = staff with no location yet.
function LocationTeamCard({ location }) {
  const theme = useTheme();
  const { data, isLoading } = useGetUsersQuery({ officeLocation: location, isActive: true, limit: 1 }); // only the total is used
  const total = data?.data?.total ?? 0;
  if (location === 'none' && !total) return null;
  const name = teamName(location);
  return (
    <ZoomLink href={`/teams/${location}`}>
      <Pressable accessibilityLabel={`${name}, ${total} people`}>
        <Card className="gap-3 p-4">
          <View className="flex-row items-center gap-3">
            <MapPin size={18} color={location === 'none' ? theme.danger : theme.accent} />
            <Text className="flex-1 font-body-semibold text-base">{name}</Text>
            <Text className="text-sm text-muted tabular-nums">{isLoading ? '…' : `${total} ${total === 1 ? 'person' : 'people'}`}</Text>
            <ChevronRight size={18} color={theme.muted} />
          </View>
          {location === 'none' && <Text className="text-sm text-muted">Staff without a location. Tap to set one.</Text>}
        </Card>
      </Pressable>
    </ZoomLink>
  );
}

// Your place in the teams: a lead sees their people (and every task of theirs, self-assigned too);
// a member sees who their lead is.
function MyTeamCard({ teams, me }) {
  const { label } = usePersonLabel();
  const isMe = (u) => String(u?._id) === String(me._id);
  const mine = teams.filter((t) => isMe(t.lead) || t.members.some(isMe));
  if (!mine.length) return null;
  return (
    <View className="gap-3">
      <Text className="text-caption text-muted">MY TEAM</Text>
      {mine.map((t) => {
        const leading = isMe(t.lead);
        const others = t.members.filter((m) => !isMe(m) && String(m._id) !== String(t.lead?._id));
        return (
          <Card key={t._id} className="gap-3 p-4">
            <Text className="font-body-semibold text-base">{t.name}</Text>
            {leading
              ? <Text className="text-sm text-muted">You lead this team. You see every task of these people, even ones they give themselves.</Text>
              : <Text className="text-sm">Your lead: <Text className="font-body-semibold">{t.lead ? label(t.lead) : 'Not set yet'}</Text></Text>}
            {others.map((m) => (
              <View key={m._id} className="flex-row items-center gap-3">
                <Avatar name={m.name} uri={m.avatar} size={28} />
                <Text className="flex-1" numberOfLines={1}>{label(m)}</Text>
              </View>
            ))}
            {leading && !others.length && <Text className="text-sm text-muted">No members yet. Ask HR or an admin to add them.</Text>}
          </Card>
        );
      })}
    </View>
  );
}

// Location teams (Surat / Mumbai / Delhi, from each person's location) on top, then departments and brand teams.
// The lead (the star in the people picker) sees and manages every task of the team's members.
// In the task people picker one tap adds the whole team.
export default function Teams() {
  const me = useSelector((s) => s.auth.user);
  const canEdit = EDITORS.includes(me?.role);
  const { data: teams = [], isLoading, isError, refetch } = useGetTeamsQuery();
  const dispatch = useDispatch();
  const refreshControl = usePullRefresh(() => {
    dispatch(userApi.util.invalidateTags(['User'])); // location team counts
    return refetch();
  });
  const [form, setForm] = useState(null); // { _id?, name, kind, owner, helpers }
  const [saveTeam, { isLoading: saving }] = useSaveTeamMutation();
  const [deleteTeam, { isLoading: deleting }] = useDeleteTeamMutation();

  const open = (t) => setForm(t
    ? { _id: t._id, name: t.name, kind: t.kind || 'department', owner: t.lead || null, helpers: t.members.filter((m) => m._id !== t.lead?._id) }
    : { name: '', kind: 'department', owner: null, helpers: [] });

  if (form) {
    const save = async () => {
      const members = [form.owner, ...form.helpers].filter(Boolean).map((u) => u._id);
      if (await runAction(saveTeam({ _id: form._id, name: form.name.trim(), kind: form.kind, lead: form.owner?._id || null, members }), form._id ? 'Team saved' : 'Team created')) setForm(null);
    };
    const count = form.helpers.length + (form.owner ? 1 : 0);
    return (
      <Screen scroll className="gap-5 pt-2">
        <PageHeader caption="TEAMS" title={form._id ? 'Edit team' : 'New team'} />
        <Input label="Name *" value={form.name} onChangeText={(name) => setForm((f) => ({ ...f, name }))} placeholder="IT, HR or a brand name" maxLength={60} />
        <View className="flex-row gap-2">
          {KINDS.map((k) => <Chip key={k.value} label={k.label} active={form.kind === k.value} onPress={() => setForm((f) => ({ ...f, kind: k.value }))} />)}
        </View>
        <View className="gap-1.5">
          <Text className="font-body-medium text-sm">Members *</Text>
          <Text className="text-sm text-muted">Star the team lead. They see and manage every task of the team.</Text>
          <PeoplePicker owner={form.owner} helpers={form.helpers} onChange={(p) => setForm((f) => ({ ...f, ...p }))} />
        </View>
        <View className="flex-row gap-2">
          <Button title="Cancel" variant="secondary" className="flex-1" onPress={() => setForm(null)} />
          <Button title="Save team" className="flex-1" loading={saving} disabled={form.name.trim().length < 2 || !count} onPress={save} />
        </View>
        {!!form._id && <ConfirmDelete label="Delete team" loading={deleting} onConfirm={async () => { if (await runAction(deleteTeam(form._id), 'Team deleted')) setForm(null); }} />}
      </Screen>
    );
  }

  return (
    <Screen scroll className="gap-5 pt-2" refreshControl={refreshControl}>
      <PageHeader caption="OPERATIONS" title="Teams" right={canEdit ? <Button title="New" icon={Plus} size="sm" onPress={() => open()} /> : undefined} />
      {!isLoading && <MyTeamCard teams={teams} me={me} />}
      <View className="gap-3">
        {LOCATIONS.map((l) => <LocationTeamCard key={l} location={l} />)}
        {isAdmin(me) && <LocationTeamCard location="none" />}
      </View>
      <Text className="text-caption text-muted">DEPARTMENTS & BRANDS</Text>
      {isLoading || isError ? <DashboardState isLoading={isLoading} isError={isError} refetch={refetch} /> : teams.length ? (
        <View className="gap-3">
          {teams.map((t) => (
            <Pressable key={t._id} disabled={!canEdit} onPress={() => open(t)} accessibilityLabel={`${t.name}, ${t.members.length} people${canEdit ? '. Edit' : ''}`}>
              <Card className="gap-3 p-4">
                <View className="flex-row items-center justify-between gap-3">
                  <Text className="flex-1 font-body-semibold text-base">{t.name}</Text>
                  <Text className="text-sm text-muted tabular-nums">{t.members.length} {t.members.length === 1 ? 'person' : 'people'}</Text>
                </View>
                <Text className="text-sm text-muted">{t.kind === 'brand' ? 'Brand' : 'Department'}{t.lead ? ` · Lead: ${t.lead.name}` : ' · No lead yet'}</Text>
              </Card>
            </Pressable>
          ))}
        </View>
      ) : (
        <EmptyState icon={UsersRound} title="No teams yet" message={canEdit ? 'Add a department (IT, HR) or a brand team and star its lead.' : 'Your team lead or HR can set up teams.'} />
      )}
    </Screen>
  );
}
