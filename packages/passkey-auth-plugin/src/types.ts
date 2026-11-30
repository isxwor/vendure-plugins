import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import { ID } from '@vendure/core';

/**
 * Options for {@link PasskeyAuthPlugin.init}.
 *
 * @category Plugin
 */
export interface PasskeyAuthPluginOptions {
    /**
     * The name the browser and the authenticator show when a passkey is created.
     * Defaults to `'Vendure'`.
     */
    rpName?: string;
    /**
     * The origins passkeys may be used from, e.g. `['https://admin.example.com']`. Each origin's
     * host name becomes the relying party ID that its passkeys are bound to.
     *
     * When unset, a request is accepted only when its `Origin` has the same host name as the
     * request itself, i.e. the Dashboard is served by this server.
     */
    origins?: string[];
    /**
     * Ask for the Administrator's current password before a passkey is added, so that a stolen
     * session cannot add a passkey of its own and keep access after the session ends.
     * Defaults to `true`.
     */
    requirePasswordToRegister?: boolean;
    /** How long registration and sign-in options stay valid, in ms. Defaults to 5 minutes. */
    challengeTtlMs?: number;
}

/** @internal */
export type ResolvedPasskeyAuthPluginOptions = Required<Omit<PasskeyAuthPluginOptions, 'origins'>> &
    Pick<PasskeyAuthPluginOptions, 'origins'>;

export type PasskeyChallengeType = 'registration' | 'authentication';

/**
 * Adds a passkey: the browser's response to the registration options.
 *
 * @category Services
 */
export interface RegisterPasskeyInput {
    response: RegistrationResponseJSON;
    /** Defaults to `'Passkey'`. */
    name?: string | null;
    /** Needed unless `requirePasswordToRegister` is off. */
    currentPassword?: string | null;
}

/**
 * Renames a passkey.
 *
 * @category Services
 */
export interface UpdatePasskeyInput {
    id: ID;
    name: string;
}
