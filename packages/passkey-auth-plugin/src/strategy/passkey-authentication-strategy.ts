import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import { AuthenticationStrategy, ID, Injector, RequestContext, User } from '@vendure/core';
import { DocumentNode } from 'graphql';
import gql from 'graphql-tag';

import { PASSKEY_STRATEGY_NAME } from '../constants';
import { PasskeyService } from '../services/passkey.service';

/**
 * The `passkey` input of the `authenticate` mutation.
 *
 * @category Auth
 */
export interface PasskeyAuthData {
    /** From `generatePasskeyAuthenticationOptions`. */
    challengeId: ID;
    /**
     * What `startAuthentication()` returned, JSON-encoded. A string because Vendure builds the
     * authentication input type on its own, where the `JSON` scalar is not available.
     */
    response: string;
}

/**
 * Signs an Administrator in with a passkey:
 *
 * ```graphql
 * mutation {
 *   authenticate(input: { passkey: { challengeId: "1", response: "{...}" } }) {
 *     ... on CurrentUser { id identifier }
 *     ... on ErrorResult { errorCode message }
 *   }
 * }
 * ```
 *
 * The plugin registers this strategy itself.
 *
 * @category Auth
 */
export class PasskeyAuthenticationStrategy implements AuthenticationStrategy<PasskeyAuthData> {
    readonly name = PASSKEY_STRATEGY_NAME;
    private passkeyService: PasskeyService;

    init(injector: Injector) {
        this.passkeyService = injector.get(PasskeyService);
    }

    defineInputType(): DocumentNode {
        return gql`
            input PasskeyAuthInput {
                challengeId: ID!
                response: String!
            }
        `;
    }

    async authenticate(ctx: RequestContext, data: PasskeyAuthData): Promise<User | false> {
        let response: AuthenticationResponseJSON;
        try {
            response = JSON.parse(data.response);
        } catch {
            return false;
        }
        return this.passkeyService.verifyAuthentication(ctx, data.challengeId, response);
    }
}
