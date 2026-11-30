import { startAuthentication, type PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser';
import { useMutation } from '@tanstack/react-query';
import { api } from '@vendure/dashboard';

import { authenticateWithPasskeyDocument, generatePasskeyAuthenticationOptionsDocument } from '../graphql';

/**
 * Signs in with a passkey: gets sign-in options, runs the browser's passkey prompt, and calls
 * `authenticate`. The session token is stored by the API client; the caller decides where to go.
 */
export function usePasskeySignIn() {
    return useMutation({
        mutationFn: async () => {
            const { generatePasskeyAuthenticationOptions: auth } = await api.mutate(
                generatePasskeyAuthenticationOptionsDocument,
                {},
            );
            const response = await startAuthentication({
                optionsJSON: auth.options as PublicKeyCredentialRequestOptionsJSON,
            });
            const { authenticate } = await api.mutate(authenticateWithPasskeyDocument, {
                challengeId: auth.challengeId,
                response: JSON.stringify(response),
            });
            if (authenticate.__typename !== 'CurrentUser') {
                throw new Error('This passkey could not sign you in');
            }
        },
    });
}
