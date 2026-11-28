export const PASSKEY_AUTH_PLUGIN_OPTIONS = Symbol('PASSKEY_AUTH_PLUGIN_OPTIONS');
export const loggerCtx = 'PasskeyAuthPlugin';

/** The key of the `authenticate` mutation input: `authenticate(input: { passkey: { ... } })`. */
export const PASSKEY_STRATEGY_NAME = 'passkey';

export const DEFAULT_RP_NAME = 'Vendure';
export const DEFAULT_CHALLENGE_TTL_MS = 5 * 60 * 1000;
