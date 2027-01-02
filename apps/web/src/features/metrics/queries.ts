import type { HostelCode, HostelMetrics } from '@complaints/shared';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api-client';
import { toApiError, unwrap } from '../../lib/errors';
import { saveFile } from '../../native/share';

export const useMetrics = (hostel: HostelCode) =>
  useQuery({
    queryKey: ['metrics', hostel],
    queryFn: () => unwrap<HostelMetrics>(api.api.hostels[':hostel'].metrics.$get({ param: { hostel } })),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

const EXPORT_TIMEOUT_MS = 90_000;
/** The file needs the sign-in header, so it is fetched and then saved from here. */
export const useExport = (hostel: HostelCode) =>
  useMutation({
    mutationFn: async () => {
      const res = await api.api.hostels[':hostel']['export.csv'].$get({ param: { hostel } }, { init: { signal: AbortSignal.timeout(EXPORT_TIMEOUT_MS) } });
      if (!res.ok) throw await toApiError(res);
      await saveFile(`${hostel.toLowerCase()}-complaints.csv`, await res.blob());
    },
  });
