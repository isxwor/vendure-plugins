# Vendure Passkey Auth Plugin

Passkey (WebAuthn) sign-in for Vendure Administrators, next to password sign-in. Built on
[SimpleWebAuthn](https://simplewebauthn.dev).

- **Login page**: a "Sign in with a passkey" button under the login form. No username needed: the
  browser offers the passkeys it holds for the site.
- **Profile page**: a Passkeys block where Administrators add, rename and delete their own passkeys.
- **Admin API**: the same operations for custom admin apps, and a `passkey` authentication strategy.

Requires Vendure **3.8 or later** and the React Dashboard (`@vendure/dashboard`) for the UI. The API
works without the Dashboard.

## Installation

```bash
npm install vendure-plugin-passkey-auth
```

Add the plugin to your Vendure config:

```ts
// vendure-config.ts
import { PasskeyAuthPlugin } from 'vendure-plugin-passkey-auth';

export const config: VendureConfig = {
    // ...
    plugins: [
        PasskeyAuthPlugin.init({
            rpName: 'My Shop',
        }),
    ],
};
```

The plugin adds its `passkey` strategy to `authOptions.adminAuthenticationStrategy` itself; password
sign-in keeps working.

### Database migration

The plugin adds two tables, `passkey_credential` and `passkey_challenge`. Generate and run a
migration:

```bash
npx vendure migrate --generate passkey-auth
npx vendure migrate --run
```

### Dashboard

The Dashboard extension is picked up automatically by `vendureDashboardPlugin` in your
`vite.config.mts`. Rebuild the Dashboard after installing the plugin:

```bash
npx vite build
```

## Options

| Option                      | Default     | Description                                                                                                       |
| --------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------- |
| `rpName`                    | `'Vendure'` | The name the browser and the authenticator show when a passkey is created.                                        |
| `origins`                   | unset       | Origins allowed to use passkeys, e.g. `['https://admin.example.com']`. Unset: the request's own host name only. |
| `requirePasswordToRegister` | `true`      | Ask for the current password before a passkey is added.                                                           |
| `challengeTtlMs`            | 5 minutes   | How long registration and sign-in options stay valid.                                                             |

### Relying party ID

A passkey is bound to a host name (the relying party ID). The plugin takes it from the `Origin` of
each request, so one config works on every environment. A passkey created on one host does not work
on another, so staging and production need their own passkeys.

When the Dashboard is served from a different host than the API, list the Dashboard's origin in
`origins`.

## Admin API

```graphql
type Passkey implements Node {
    id: ID!
    createdAt: DateTime!
    name: String!
    """
    singleDevice, or multiDevice for a passkey synced between devices
    """
    deviceType: String!
    backedUp: Boolean!
    lastUsedAt: DateTime
}

type PasskeyAuthenticationOptions {
    """
    Pass back in authenticate(input: { passkey: { challengeId, response } }), with response
    being the JSON-encoded credential from navigator.credentials.get()
    """
    challengeId: ID!
    """
    PublicKeyCredentialRequestOptionsJSON, for navigator.credentials.get()
    """
    options: JSON!
}

extend type Query {
    """
    The passkeys of the signed-in Administrator
    """
    activeAdministratorPasskeys: [Passkey!]!
}

extend type Mutation {
    """
    PublicKeyCredentialCreationOptionsJSON, for navigator.credentials.create()
    """
    generatePasskeyRegistrationOptions: JSON!
    """
    Adds a passkey from the response to generatePasskeyRegistrationOptions. currentPassword is
    needed unless the plugin's requirePasswordToRegister option is off.
    """
    verifyPasskeyRegistration(response: JSON!, name: String, currentPassword: String): Passkey!
    renamePasskey(id: ID!, name: String!): Passkey!
    deletePasskey(id: ID!): Boolean!
    """
    Sign-in options; no session needed
    """
    generatePasskeyAuthenticationOptions: PasskeyAuthenticationOptions!
}
```

### Signing in from a custom app

1. Call `generatePasskeyAuthenticationOptions` to get `{ challengeId, options }`.
2. Pass `options` to `startAuthentication()` from `@simplewebauthn/browser` (or to
   `navigator.credentials.get()`).
3. Call the core `authenticate` mutation with the result, JSON-encoded:

```graphql
mutation SignInWithPasskey($challengeId: ID!, $response: String!) {
    authenticate(input: { passkey: { challengeId: $challengeId, response: $response } }) {
        ... on CurrentUser {
            id
            identifier
        }
        ... on ErrorResult {
            errorCode
            message
        }
    }
}
```

`response` is a JSON string rather than `JSON`, because Vendure builds authentication input types on
their own, where the `JSON` scalar is not available.

## Events

`PasskeyEvent` is published when a User adds (`created`), renames (`updated`) or deletes (`deleted`)
one of their passkeys. Use it for security notifications, such as "A passkey was added to your
account". `event.entity.userId` is the owner.

```ts
import { AdministratorService } from '@vendure/core';
import { EmailEventListener } from '@vendure/email-plugin';
import { PasskeyEvent } from 'vendure-plugin-passkey-auth';

export const passkeyAddedHandler = new EmailEventListener('passkey-added')
    .on(PasskeyEvent)
    .filter(event => event.type === 'created')
    .loadData(async ({ event, injector }) => {
        const administrator = await injector
            .get(AdministratorService)
            .findOneByUserId(event.ctx, event.entity.userId);
        return { administrator };
    })
    .setRecipient(event => event.data.administrator?.emailAddress ?? '')
    .setFrom('{{ fromAddress }}')
    .setSubject('A passkey was added to your account')
    .setTemplateVars(event => ({ passkeyName: event.entity.name }));
```

Signing in with a passkey publishes the core `AttemptedLoginEvent` (with strategy `'passkey'`) and
`LoginEvent`. Passkeys removed because their Administrator was deleted publish no event.

## Services

`PasskeyService` is exported for use in your own plugins. Its methods take the User whose passkeys
they act on, e.g. `findAllByUserId(ctx, userId)`, `register(ctx, userId, input)`,
`update(ctx, userId, input)` and `delete(ctx, userId, id)`; check access before passing a User other
than the signed-in one.

## Security

- Every operation except `generatePasskeyAuthenticationOptions` needs a session and acts only on the
  signed-in User's own passkeys. The User comes from the session, never from an argument, and
  another User's passkey is reported as not found.
- Adding a passkey needs an Administrator and, by default, the current password, so a stolen session
  cannot add a passkey of its own.
- Sign-in needs user verification (fingerprint, face or device PIN), a single-use unexpired challenge,
  a matching origin and relying party ID, and a signature counter that has not gone backwards. The
  User must still be an Administrator. Every failure is a plain `INVALID_CREDENTIALS_ERROR`.
- Challenges are stored in the database, so sign-in works across several server instances.
- Only public keys are stored. Passkeys are removed when their User is deleted, and when an
  Administrator is (soft) deleted.
- Attestation is not checked (`attestationType: 'none'`), so any authenticator is accepted.

### Other authentication plugins

If another plugin wraps the `native` (password) strategy, for example for two-factor authentication,
keep the wrapper's `name` as `'native'` and expose `verifyUserPassword`: this plugin finds the
password strategy by name to check the current password.

## Upgrading

### From 0.1.x

`passkey_challenge` changes: the `rpId` column is dropped (it is derived from `origin`), `challenge`
gets a unique index, and `userId` gets a foreign key to `user`. Generate and run a migration. The
table only holds short-lived challenges, so no data needs to be kept.

`PasskeyService` methods were renamed and now take the User's id: `findOwn` → `findAllByUserId`,
`verifyRegistration` → `register`, `rename` → `update`, `verifyAuthentication` → `authenticate`,
`deleteAllForUser` → `deleteAllByUserId`. The GraphQL API is unchanged.

## Compatibility

| Plugin | Vendure |
| ------ | ------- |
| 0.x    | ^3.8.0  |

## License

MIT
