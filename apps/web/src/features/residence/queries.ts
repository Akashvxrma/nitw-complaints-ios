import type { Residence } from '@complaints/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api-client';
import { ApiError, unwrap } from '../../lib/errors';
import { setResidence } from '../../lib/session';

/** Registering or moving changes what every page may show, so everything is asked for again. */
function useRoomAction<In>(run: (input: In) => Promise<{ residence: Residence }>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: ({ residence }) => {
      setResidence(residence);
      void client.invalidateQueries();
    },
    // Someone else took the last bed: show the beds as they are now.
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) void client.invalidateQueries({ queryKey: ['rooms'] });
    },
  });
}

export const useRegisterRoom = () => useRoomAction((placeId: string) => unwrap<{ residence: Residence }>(api.api.residence.$post({ json: { placeId } })));
export const useChangeRoom = () => useRoomAction((input: { placeId: string; reason: string }) => unwrap<{ residence: Residence }>(api.api.residence.change.$post({ json: input })));
