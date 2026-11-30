import { SUPER_ADMIN_USER_IDENTIFIER, SUPER_ADMIN_USER_PASSWORD } from '@vendure/common/lib/shared-constants';
import {
    AuthenticationStrategy,
    EventBus,
    ID,
    Injector,
    mergeConfig,
    NativeAuthenticationData,
    NativeAuthenticationStrategy,
    RequestContext,
    TransactionalConnection,
} from '@vendure/core';
import { createTestEnvironment, registerInitializer, SqljsInitializer } from '@vendure/testing';
import gql from 'graphql-tag';
import path from 'path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { initialData } from '../../../e2e-common/e2e-initial-data';
import { TEST_SETUP_TIMEOUT_MS, testConfig } from '../../../e2e-common/test-config';
import { PasskeyChallenge } from '../src/entities/passkey-challenge.entity';
import { PasskeyCredential } from '../src/entities/passkey-credential.entity';
import { PasskeyAuthPlugin } from '../src/passkey-auth.plugin';
import { PasskeyEvent } from '../src/passkey.event';

import { FakeAuthenticator } from './fake-authenticator';

registerInitializer('sqljs', new SqljsInitializer(path.join(__dirname, '__data__')));

const baseTestConfig = testConfig();
const PORT = baseTestConfig.apiOptions.port;
const ORIGIN = `http://localhost:${PORT}`;
const RP_ID = 'localhost';

const PASSKEY_FIELDS = `id name deviceType backedUp lastUsedAt`;

const LIST = gql`
    query { activeAdministratorPasskeys { ${PASSKEY_FIELDS} } }
`;
const REG_OPTIONS = gql`
    mutation {
        generatePasskeyRegistrationOptions
    }
`;
const VERIFY_REG = gql`
    mutation ($response: JSON!, $name: String, $currentPassword: String) {
        verifyPasskeyRegistration(response: $response, name: $name, currentPassword: $currentPassword) { ${PASSKEY_FIELDS} }
    }
`;
const RENAME = gql`
    mutation ($id: ID!, $name: String!) {
        renamePasskey(id: $id, name: $name) {
            id
            name
        }
    }
`;
const DELETE = gql`
    mutation ($id: ID!) {
        deletePasskey(id: $id)
    }
`;
const AUTH_OPTIONS = gql`
    mutation {
        generatePasskeyAuthenticationOptions {
            challengeId
            options
        }
    }
`;
const AUTHENTICATE = gql`
    mutation ($input: AuthenticationInput!) {
        authenticate(input: $input) {
            __typename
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
`;
const ME = gql`
    query {
        activeAdministrator {
            emailAddress
        }
    }
`;
const CREATE_ADMIN = gql`
    mutation ($input: CreateAdministratorInput!) {
        createAdministrator(input: $input) {
            id
            emailAddress
        }
    }
`;
const DELETE_ADMIN = gql`
    mutation ($id: ID!) {
        deleteAdministrator(id: $id) {
            result
        }
    }
`;

/**
 * Wraps the native strategy without subclassing it, as another plugin might (e.g. two-factor
 * authentication), so the suite also checks that the password is still found and checked.
 */
class WrappedNativeStrategy implements AuthenticationStrategy<NativeAuthenticationData> {
    readonly name = 'native';
    constructor(private inner = new NativeAuthenticationStrategy()) {}
    init(injector: Injector) {
        return this.inner.init(injector);
    }
    defineInputType() {
        return this.inner.defineInputType();
    }
    authenticate(ctx: RequestContext, data: NativeAuthenticationData) {
        return this.inner.authenticate(ctx, data);
    }
    verifyUserPassword(ctx: RequestContext, userId: ID, password: string) {
        return this.inner.verifyUserPassword(ctx, userId, password);
    }
}

describe('passkey auth plugin', () => {
    const { server, adminClient } = createTestEnvironment(
        mergeConfig(baseTestConfig, {
            apiOptions: { port: PORT },
            authOptions: { adminAuthenticationStrategy: [new WrappedNativeStrategy()] },
            plugins: [PasskeyAuthPlugin.init({ rpName: 'Test' })],
        }),
    );

    const OTHER_EMAIL = 'other@test.com';
    const OTHER_PASSWORD = 'other-password';
    let otherAdminId: string;
    const events: PasskeyEvent[] = [];

    /** The PasskeyEvents published since the last call. Events go out after the transaction commits. */
    async function takeEvents(expected: number) {
        for (let i = 0; i < 20 && events.length < expected; i++) {
            await new Promise(resolve => setTimeout(resolve, 50));
        }
        await new Promise(resolve => setTimeout(resolve, 100));
        return events.splice(0);
    }

    beforeAll(async () => {
        await server.init({ initialData, customerCount: 0 });
        server.app.get(EventBus).ofType(PasskeyEvent).subscribe(event => events.push(event));
        adminClient.setHeader('Origin', ORIGIN);
        await adminClient.asSuperAdmin();
        const { createAdministrator } = await adminClient.query(CREATE_ADMIN, {
            input: {
                firstName: 'Other',
                lastName: 'Admin',
                emailAddress: OTHER_EMAIL,
                password: OTHER_PASSWORD,
                roleIds: ['1'],
            },
        });
        otherAdminId = createAdministrator.id;
    }, TEST_SETUP_TIMEOUT_MS);

    afterAll(async () => {
        await server.destroy();
    });

    beforeEach(() => {
        adminClient.setHeader('Origin', ORIGIN);
    });

    async function register(
        authenticator: FakeAuthenticator,
        password: string | null = SUPER_ADMIN_USER_PASSWORD,
        name = 'Laptop',
    ) {
        const { generatePasskeyRegistrationOptions: options } = await adminClient.query(REG_OPTIONS);
        const { verifyPasskeyRegistration } = await adminClient.query(VERIFY_REG, {
            response: authenticator.register(options),
            name,
            currentPassword: password,
        });
        return verifyPasskeyRegistration;
    }

    async function signIn(
        authenticator: FakeAuthenticator,
        overrides?: Parameters<FakeAuthenticator['authenticate']>[1],
    ) {
        await adminClient.asAnonymousUser();
        const { generatePasskeyAuthenticationOptions: auth } = await adminClient.query(AUTH_OPTIONS);
        const response = authenticator.authenticate(auth.options, overrides);
        const { authenticate } = await adminClient.query(AUTHENTICATE, {
            input: { passkey: { challengeId: auth.challengeId, response: JSON.stringify(response) } },
        });
        return { authenticate, auth, response };
    }

    const superadminKey = new FakeAuthenticator(RP_ID, ORIGIN);

    describe('registration', () => {
        it('needs a session', async () => {
            await adminClient.asAnonymousUser();
            await expect(adminClient.query(REG_OPTIONS)).rejects.toThrow(/not currently authorized/);
        });

        it('needs the current password', async () => {
            await adminClient.asSuperAdmin();
            await expect(register(new FakeAuthenticator(RP_ID, ORIGIN), null)).rejects.toThrow(
                /current password is incorrect/,
            );
            await expect(register(new FakeAuthenticator(RP_ID, ORIGIN), 'wrong')).rejects.toThrow(
                /current password is incorrect/,
            );
        });

        it('refuses a request from a foreign origin', async () => {
            await adminClient.asSuperAdmin();
            adminClient.setHeader('Origin', 'https://evil.example');
            await expect(adminClient.query(REG_OPTIONS)).rejects.toThrow(/not currently authorized/);
        });

        it('refuses a response made for another origin', async () => {
            await adminClient.asSuperAdmin();
            const authenticator = new FakeAuthenticator(RP_ID, 'https://evil.example');
            await expect(register(authenticator)).rejects.toThrow(/could not be verified/);
        });

        it('refuses a response without user verification', async () => {
            await adminClient.asSuperAdmin();
            const { generatePasskeyRegistrationOptions: options } = await adminClient.query(REG_OPTIONS);
            await expect(
                adminClient.query(VERIFY_REG, {
                    response: new FakeAuthenticator(RP_ID, ORIGIN).register(options, { userVerified: false }),
                    currentPassword: SUPER_ADMIN_USER_PASSWORD,
                }),
            ).rejects.toThrow(/could not be verified/);
        });

        it('adds a passkey', async () => {
            await adminClient.asSuperAdmin();
            const passkey = await register(superadminKey);
            expect(passkey).toMatchObject({ name: 'Laptop', deviceType: 'singleDevice', lastUsedAt: null });

            const { activeAdministratorPasskeys } = await adminClient.query(LIST);
            expect(activeAdministratorPasskeys.map((p: any) => p.id)).toEqual([passkey.id]);

            const published = await takeEvents(1);
            expect(published.map(e => [e.type, e.input])).toEqual([['created', { name: 'Laptop' }]]);
            expect(published[0].entity.credentialId).toBe(superadminKey.credentialId);
        });

        it('cannot use the same options twice', async () => {
            await adminClient.asSuperAdmin();
            const { generatePasskeyRegistrationOptions: options } = await adminClient.query(REG_OPTIONS);
            const key = new FakeAuthenticator(RP_ID, ORIGIN);
            const response = key.register(options);
            await adminClient.query(VERIFY_REG, { response, currentPassword: SUPER_ADMIN_USER_PASSWORD });
            await expect(
                adminClient.query(VERIFY_REG, {
                    response: new FakeAuthenticator(RP_ID, ORIGIN).register(options),
                    currentPassword: SUPER_ADMIN_USER_PASSWORD,
                }),
            ).rejects.toThrow(/expired/);
        });
    });

    describe('sign-in', () => {
        it('signs in with the passkey and gets a working session', async () => {
            const { authenticate } = await signIn(superadminKey);
            expect(authenticate).toMatchObject({
                __typename: 'CurrentUser',
                identifier: SUPER_ADMIN_USER_IDENTIFIER,
            });

            const { activeAdministrator } = await adminClient.query(ME);
            expect(activeAdministrator).not.toBeNull();

            const { activeAdministratorPasskeys } = await adminClient.query(LIST);
            const used = activeAdministratorPasskeys.find((p: any) => p.name === 'Laptop');
            expect(used.lastUsedAt).not.toBeNull();
        });

        it('cannot replay a response', async () => {
            const { auth, response } = await signIn(superadminKey);
            await adminClient.asAnonymousUser();
            const { authenticate } = await adminClient.query(AUTHENTICATE, {
                input: { passkey: { challengeId: auth.challengeId, response: JSON.stringify(response) } },
            });
            expect(authenticate.errorCode).toBe('INVALID_CREDENTIALS_ERROR');
        });

        it('refuses a response made for another origin', async () => {
            const { authenticate } = await signIn(superadminKey, { origin: 'https://evil.example' });
            expect(authenticate.errorCode).toBe('INVALID_CREDENTIALS_ERROR');
        });

        it('refuses a counter that goes backwards', async () => {
            const { authenticate } = await signIn(superadminKey, { counter: 1 });
            expect(authenticate.errorCode).toBe('INVALID_CREDENTIALS_ERROR');
        });

        it('refuses an unknown passkey', async () => {
            const { authenticate } = await signIn(new FakeAuthenticator(RP_ID, ORIGIN));
            expect(authenticate.errorCode).toBe('INVALID_CREDENTIALS_ERROR');
        });

        it('refuses an expired challenge', async () => {
            // A good response for a still-registered passkey, so only the expiry can make it fail.
            superadminKey.counter = 100;
            await adminClient.asAnonymousUser();
            const { generatePasskeyAuthenticationOptions: auth } = await adminClient.query(AUTH_OPTIONS);
            await server.app
                .get(TransactionalConnection)
                .getRepository(PasskeyChallenge)
                .update({ challenge: auth.options.challenge }, { expiresAt: new Date(Date.now() - 1000) });
            const { authenticate } = await adminClient.query(AUTHENTICATE, {
                input: {
                    passkey: {
                        challengeId: auth.challengeId,
                        response: JSON.stringify(superadminKey.authenticate(auth.options)),
                    },
                },
            });
            expect(authenticate.errorCode).toBe('INVALID_CREDENTIALS_ERROR');
        });
    });

    describe('ownership', () => {
        let superadminPasskeyId: string;

        beforeAll(async () => {
            await adminClient.asSuperAdmin();
            const { activeAdministratorPasskeys } = await adminClient.query(LIST);
            superadminPasskeyId = activeAdministratorPasskeys.find((p: any) => p.name === 'Laptop').id;
            events.splice(0);
        });

        it('lists only the signed-in administrator’s passkeys', async () => {
            await adminClient.asUserWithCredentials(OTHER_EMAIL, OTHER_PASSWORD);
            const { activeAdministratorPasskeys } = await adminClient.query(LIST);
            expect(activeAdministratorPasskeys).toEqual([]);
        });

        it('cannot rename another administrator’s passkey', async () => {
            await adminClient.asUserWithCredentials(OTHER_EMAIL, OTHER_PASSWORD);
            await expect(
                adminClient.query(RENAME, { id: superadminPasskeyId, name: 'mine' }),
            ).rejects.toThrow(/No PasskeyCredential with the id/);
        });

        it('cannot delete another administrator’s passkey', async () => {
            await adminClient.asUserWithCredentials(OTHER_EMAIL, OTHER_PASSWORD);
            await expect(adminClient.query(DELETE, { id: superadminPasskeyId })).rejects.toThrow(
                /No PasskeyCredential with the id/,
            );
            await adminClient.asSuperAdmin();
            const { activeAdministratorPasskeys } = await adminClient.query(LIST);
            expect(activeAdministratorPasskeys.map((p: any) => p.id)).toContain(superadminPasskeyId);
            expect(await takeEvents(0)).toEqual([]);
        });

        it('renames and deletes its own passkey', async () => {
            await adminClient.asSuperAdmin();
            const { renamePasskey } = await adminClient.query(RENAME, {
                id: superadminPasskeyId,
                name: '  Phone  ',
            });
            expect(renamePasskey.name).toBe('Phone');
            const { deletePasskey } = await adminClient.query(DELETE, { id: superadminPasskeyId });
            expect(deletePasskey).toBe(true);

            const published = await takeEvents(2);
            expect(published.map(e => [e.type, e.input])).toEqual([
                ['updated', { name: 'Phone' }],
                ['deleted', published[1].entity.id],
            ]);
            expect(published[1].entity.id).toBeDefined();
            expect(published[1].entity.credentialId).toBe(superadminKey.credentialId);

            const { authenticate } = await signIn(superadminKey);
            expect(authenticate.errorCode).toBe('INVALID_CREDENTIALS_ERROR');
        });
    });

    describe('deleted administrator', () => {
        it('removes their passkeys, and they cannot sign in', async () => {
            const key = new FakeAuthenticator(RP_ID, ORIGIN);
            await adminClient.asUserWithCredentials(OTHER_EMAIL, OTHER_PASSWORD);
            await register(key, OTHER_PASSWORD);

            await adminClient.asSuperAdmin();
            events.splice(0);
            await adminClient.query(DELETE_ADMIN, { id: otherAdminId });
            await new Promise(resolve => setTimeout(resolve, 200));
            expect(await takeEvents(0)).toEqual([]);

            const rows = await server.app
                .get(TransactionalConnection)
                .getRepository(PasskeyCredential)
                .find({ where: { credentialId: key.credentialId } });
            expect(rows).toEqual([]);
            const { authenticate } = await signIn(key);
            expect(authenticate.errorCode).toBe('INVALID_CREDENTIALS_ERROR');
        });
    });
});
