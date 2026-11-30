import { useRouter } from '@tanstack/react-router';
import { Button, toast } from '@vendure/dashboard';
import { KeyRoundIcon, Loader2 } from 'lucide-react';

import { usePasskeySignIn } from '../hooks/use-passkey-sign-in';
import { passkeyErrorMessage, passkeysSupported } from '../utils/webauthn';

/**
 * "Sign in with a passkey", under the login form. No username needed: the browser offers the
 * passkeys it holds for this site.
 */
export function PasskeyLoginButton() {
  const router = useRouter();
  const signIn = usePasskeySignIn();

  if (!passkeysSupported()) {
    return null;
  }

  const handleClick = () =>
    signIn.mutate(undefined, {
      onSuccess: () => {
        // The Dashboard decides whether it is signed in only when it loads, so reload into the
        // page the login was redirected from. buildLocation keeps the redirect same-origin.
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

  const busy = signIn.isPending || signIn.isSuccess;
  return (
    <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={handleClick}>
      {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRoundIcon className="mr-2 h-4 w-4" />}
      Sign in with a passkey
    </Button>
  );
}
