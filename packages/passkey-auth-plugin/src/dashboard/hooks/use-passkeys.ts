import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@vendure/dashboard';

import { PASSKEYS_QUERY_KEY } from '../constants';
import { activeAdministratorPasskeysDocument } from '../graphql';

/** The signed-in Administrator's passkeys, newest first. */
export function usePasskeys() {
    return useQuery({
        queryKey: PASSKEYS_QUERY_KEY,
        queryFn: async () =>
            (await api.query(activeAdministratorPasskeysDocument, {})).activeAdministratorPasskeys,
    });
}

/** Refetches the passkey list after a change. */
export function useInvalidatePasskeys() {
    const queryClient = useQueryClient();
    return () => queryClient.invalidateQueries({ queryKey: PASSKEYS_QUERY_KEY });
}
