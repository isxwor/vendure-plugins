import { startAuthentication } from '@simplewebauthn/browser';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { api, Button, toast } from '@vendure/dashboard';
import { KeyRoundIcon, Loader2 } from 'lucide-react';

import { authenticateWithPasskeyDocument, generatePasskeyAuthenticationOptionsDocument } from './graphql';
import { passkeyErrorMessage, passkeysSupported } from './webauthn-support';

/**
 * "Sign in with a passkey", under the login form. No username needed: the browser offers the
 * passkeys it holds for this site.
 */
export function PasskeyLoginButton() {
  const router = useRouter();

  const signIn = useMutation({
    mutationFn: async () => {
      const { generatePasskeyAuthenticationOptions: auth } = await api.mutate(
        generatePasskeyAuthenticationOptionsDocument,
        {},
      );
      const response = await startAuthentication({ optionsJSON: auth.options as any });
      const { authenticate } = await api.mutate(authenticateWithPasskeyDocument, {
        challengeId: auth.challengeId,
        response: JSON.stringify(response),
      });
      if (authenticate.__typename !== 'CurrentUser') {
        throw new Error('This passkey could not sign you in');
      }
    },
    onSuccess: () => {
      // The session token is stored by the API client. The Dashboard decides whether it is signed
      // in only when it loads, so reload into the page the login was redirected from.
      const redirect = new URLSearchParams(window.location.search).get('redirect');
      window.location.assign(router.buildLocation({ to: redirect || '/' }).href);
    },
    onError: error => {
      const message = passkeyErrorMessage(error);
      if (message) {
        toast.error('Passkey sign-in failed', { description: message });
      }
    },
  });

  if (!passkeysSupported()) {
    return null;
  }

  return (
    <Button
      type="button"
      variant="outline"
      className="w-full"
      disabled={signIn.isPending || signIn.isSuccess}
      onClick={() => signIn.mutate()}
    >
      {signIn.isPending || signIn.isSuccess ? (
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      ) : (
        <KeyRoundIcon className="mr-2 h-4 w-4" />
      )}
      Sign in with a passkey
    </Button>
  );
}
