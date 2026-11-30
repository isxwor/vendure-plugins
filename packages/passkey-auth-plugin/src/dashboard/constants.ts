/** React Query key of the signed-in Administrator's passkeys. */
export const PASSKEYS_QUERY_KEY = ['passkey-auth', 'activeAdministratorPasskeys'] as const;

/** Matches the server's limit. */
export const MAX_PASSKEY_NAME_LENGTH = 100;
