import { startRegistration, type PublicKeyCredentialCreationOptionsJSON } from '@simplewebauthn/browser';
import { useMutation } from '@tanstack/react-query';
import { api } from '@vendure/dashboard';

import { generatePasskeyRegistrationOptionsDocument, verifyPasskeyRegistrationDocument } from '../graphql';

import { useInvalidatePasskeys } from './use-passkeys';

export interface AddPasskeyVariables {
    name: string;
    currentPassword: string;
}

/** Gets registration options, runs the browser's passkey prompt, and stores the new passkey. */
export function useAddPasskey() {
    const invalidate = useInvalidatePasskeys();
    return useMutation({
        mutationFn: async ({ name, currentPassword }: AddPasskeyVariables) => {
            const { generatePasskeyRegistrationOptions } = await api.mutate(
                generatePasskeyRegistrationOptionsDocument,
                {},
            );
            const response = await startRegistration({
                optionsJSON: generatePasskeyRegistrationOptions as PublicKeyCredentialCreationOptionsJSON,
            });
            const { verifyPasskeyRegistration } = await api.mutate(verifyPasskeyRegistrationDocument, {
                response,
                name,
                currentPassword,
            });
            return verifyPasskeyRegistration;
        },
        onSuccess: invalidate,
    });
}
