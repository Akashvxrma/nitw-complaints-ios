import type { AdminUser, ContactPatchInput, MergeInput, MergeResult, ModerateInput, ModerationQueue, AdminContacts, HostelCode, PlaceOption, PlaceOverrideInput, ResidentRow, StatusChangeInput, RoleAssignment } from '@complaints/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api-client';
import { unwrap } from '../../lib/errors';

export const useModerationQueue = () =>
  useQuery({ queryKey: ['moderation'], queryFn: () => unwrap<ModerationQueue>(api.api.admin.moderation.$get()), refetchInterval: 60_000 });

export const useAdminContacts = () => useQuery({ queryKey: ['admin-contacts'], queryFn: () => unwrap<AdminContacts>(api.api.admin.contacts.$get()) });

/** The API answers nothing shorter: a search returns rooms, so it has to be for someone. */
export const RESIDENT_QUERY_MIN = 2;
/** By name or door number, in one hostel. */
export const useResidents = (q: string, hostel: HostelCode) =>
  useQuery({ queryKey: ['residents', hostel, q], enabled: q.length >= RESIDENT_QUERY_MIN, placeholderData: keepPreviousData, queryFn: () => unwrap<{ residents: ResidentRow[] }>(api.api.residents.$get({ query: { hostel, q } })) });

/** An admin write changes what the public pages show, so all of it is refetched. */
function useAdminAction<In, Out>(run: (input: In) => Promise<Out>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSettled: () => client.invalidateQueries(),
  });
}

export const useModerate = (publicId: string) =>
  useAdminAction((json: ModerateInput) => unwrap(api.api.admin.issues[':publicId'].moderate.$post({ param: { publicId }, json })));

export const useMerge = () => useAdminAction((json: MergeInput) => unwrap<MergeResult>(api.api.admin.issues.merge.$post({ json })));

export const useApproveOverride = (publicId: string) =>
  useAdminAction((json: StatusChangeInput) => unwrap(api.api.issues[':publicId'].status.$patch({ param: { publicId }, json })));

export const useSaveContact = (contactId: string) =>
  useAdminAction((json: ContactPatchInput) => unwrap(api.api.admin.contacts[':contactId'].$patch({ param: { contactId }, json })));

export const useSaveOverride = (placeId: string) =>
  useAdminAction((json: PlaceOverrideInput) => unwrap<PlaceOption>(api.api.admin.places[':placeId'].$patch({ param: { placeId }, json })));

export const useMoveResident = (id: string) =>
  useAdminAction((json: { placeId: string | null; note: string }) => unwrap<ResidentRow>(api.api.residents[':id'].room.$patch({ param: { id }, json })));

/** Part 8: role and resolver scope. A full address is matched server-side by its keyed hash. */
export const useUserSearch = (q: string) =>
  useQuery({
    queryKey: ['admin-users', q],
    enabled: q.trim().length >= 2,
    queryFn: () => unwrap<{ users: AdminUser[] }>(api.api.admin.users.$get({ query: { q: q.trim() } })),
  });

export const useAssignRole = (id: string) =>
  useAdminAction((json: RoleAssignment) => unwrap<{ user: AdminUser }>(api.api.admin.users[':id'].role.$patch({ param: { id }, json })));
