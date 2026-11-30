import { browserSupportsWebAuthn, WebAuthnError } from '@simplewebauthn/browser';

export const passkeysSupported = () => browserSupportsWebAuthn();

/** A message for a failed browser prompt, or `undefined` when the user just closed it. */
export function passkeyErrorMessage(error: unknown): string | undefined {
    if (error instanceof WebAuthnError && error.code === 'ERROR_CEREMONY_ABORTED') {
        return undefined;
    }
    if (error instanceof Error && error.name === 'NotAllowedError') {
        // Cancelled, timed out, or no passkey for this site on the device.
        return undefined;
    }
    return error instanceof Error ? error.message : String(error);
}
