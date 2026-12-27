import type { HostelCode, HostelMetrics } from '@complaints/shared';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api-client';
import { toApiError, unwrap } from '../../lib/errors';

export const useMetrics = (hostel: HostelCode) =>
  useQuery({
    queryKey: ['metrics', hostel],
    queryFn: () => unwrap<HostelMetrics>(api.api.hostels[':hostel'].metrics.$get({ param: { hostel } })),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

/** The file needs the sign-in header, so it is fetched and then handed to the browser. */
export const useExport = (hostel: HostelCode) =>
  useMutation({
    mutationFn: async () => {
      const res = await api.api.hostels[':hostel']['export.csv'].$get({ param: { hostel } });
      if (!res.ok) throw await toApiError(res);
      const url = URL.createObjectURL(await res.blob());
      const link = Object.assign(document.createElement('a'), { href: url, download: `${hostel.toLowerCase()}-complaints.csv` });
      link.click();
      URL.revokeObjectURL(url);
    },
  });
