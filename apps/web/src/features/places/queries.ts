import type { HostelCode, HostelLive, Place, PlaceOption } from '@complaints/shared';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { indexLive } from '../../components/hostel-plan/heat';
import { api } from '../../lib/api-client';
import { unwrap } from '../../lib/errors';

export const roomsOptions = (hostel: HostelCode, block: string, floor: number) => queryOptions({
  queryKey: ['rooms', hostel, block, floor] as const,
  queryFn: async () => unwrap<{ rooms: PlaceOption[] }>(api.api.hostels[':hostel'].rooms.$get({ param: { hostel }, query: { block, floor, all: 'true' } })),
  // Beds are taken all the time in the first week; the API still has the last word (ROOM_FULL).
  staleTime: 15_000,
});

/** Doors, beds and how many are taken on one part of one floor, with the hostel office's corrections. */
export function useRooms(hostel: HostelCode | undefined, block: string | undefined, floor: number | undefined) {
  const on = hostel !== undefined && block !== undefined && floor !== undefined;
  const query = useQuery({ ...roomsOptions(hostel ?? 'K18', block ?? '', floor ?? 0), enabled: on });
  const byId = useMemo(() => new Map(query.data?.rooms.map((r) => [r.id, r])), [query.data]);
  /** Closed by the hostel office: marked for whoever can reopen it, left out for everyone else. */
  const isClosed = (place: Place) => query.isSuccess && (!byId.has(place.id) || byId.get(place.id)!.active === false);
  return { ...query, byId, isClosed, labelOf: (place: Place) => byId.get(place.id)?.label ?? place.label };
}

/** Open complaints by floor and shared place. Bedrooms never appear in it by themselves. */
export function useLive(hostel: HostelCode | undefined) {
  const query = useQuery({
    queryKey: ['live', hostel],
    queryFn: async () => unwrap<HostelLive>(api.api.hostels[':hostel'].live.$get({ param: { hostel: hostel! } })),
    enabled: hostel !== undefined,
    staleTime: 60_000,
  });
  const index = useMemo(() => indexLive(query.data), [query.data]);
  return { ...query, index };
}
