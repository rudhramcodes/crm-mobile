import { useCallback } from 'react';
import { useGetTeamsQuery } from '@/services/teamApi';
import { personLabel, personTag } from '@/utils/users';

// "Faizal Shaikh (TL · IT Department)" from the cached teams list. label(u) for one line, tag(u) for a muted second line.
export function usePersonLabel() {
  const teams = useGetTeamsQuery().data;
  const label = useCallback((u) => personLabel(u, teams || []), [teams]);
  const tag = useCallback((u) => personTag(u, teams || []), [teams]);
  return { label, tag, teams: teams || [] };
}
