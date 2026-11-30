import { useMutation } from '@tanstack/react-query';
import { api } from '@vendure/dashboard';

import { deletePasskeyDocument } from '../graphql';

import { useInvalidatePasskeys } from './use-passkeys';

export function useDeletePasskey() {
    const invalidate = useInvalidatePasskeys();
    return useMutation({
        mutationFn: (id: string) => api.mutate(deletePasskeyDocument, { id }),
        onSuccess: invalidate,
    });
}
