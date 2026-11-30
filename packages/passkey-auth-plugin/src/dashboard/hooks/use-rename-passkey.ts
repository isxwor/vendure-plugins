import { useMutation } from '@tanstack/react-query';
import { api } from '@vendure/dashboard';

import { renamePasskeyDocument } from '../graphql';

import { useInvalidatePasskeys } from './use-passkeys';

export function useRenamePasskey() {
    const invalidate = useInvalidatePasskeys();
    return useMutation({
        mutationFn: async (variables: { id: string; name: string }) =>
            (await api.mutate(renamePasskeyDocument, variables)).renamePasskey,
        onSuccess: invalidate,
    });
}
