import { Inject, Injectable } from '@nestjs/common';
import { ID, RequestContext, TransactionalConnection } from '@vendure/core';
import { IsNull, LessThan } from 'typeorm';

import { PASSKEY_AUTH_PLUGIN_OPTIONS } from '../constants';
import { PasskeyChallenge } from '../entities/passkey-challenge.entity';
import { PasskeyChallengeType, ResolvedPasskeyAuthPluginOptions } from '../types';

/** What identifies the challenge to consume: its id (sign-in) or its value (registration). */
export interface PasskeyChallengeLookup {
    id?: ID;
    challenge?: string;
    /** The User the challenge was issued to; `null` for sign-in challenges. */
    userId: ID | null;
}

/**
 * Stores the challenges issued with passkey options and hands each one out at most once.
 *
 * @category Services
 */
@Injectable()
export class PasskeyChallengeService {
    /** @internal */
    constructor(
        @Inject(PASSKEY_AUTH_PLUGIN_OPTIONS) private options: ResolvedPasskeyAuthPluginOptions,
        private connection: TransactionalConnection,
    ) {}

    /** Stores a new challenge, and removes expired ones. */
    async issue(
        ctx: RequestContext,
        input: { challenge: string; type: PasskeyChallengeType; origin: string; userId: ID | null },
    ): Promise<PasskeyChallenge> {
        const repo = this.connection.getRepository(ctx, PasskeyChallenge);
        await repo.delete({ expiresAt: LessThan(new Date()) });
        return repo.save(
            new PasskeyChallenge({
                ...input,
                expiresAt: new Date(Date.now() + this.options.challengeTtlMs),
            }),
        );
    }

    /**
     * Finds an unexpired challenge and deletes it, so it cannot be used twice. When two requests
     * race for the same challenge, only the one whose delete removed the row gets it.
     */
    async consume(
        ctx: RequestContext,
        type: PasskeyChallengeType,
        lookup: PasskeyChallengeLookup,
    ): Promise<PasskeyChallenge | undefined> {
        if (lookup.id == null && !lookup.challenge) {
            return undefined;
        }
        const repo = this.connection.getRepository(ctx, PasskeyChallenge);
        const challenge = await repo.findOne({
            where: {
                type,
                ...(lookup.id != null ? { id: lookup.id } : {}),
                ...(lookup.challenge ? { challenge: lookup.challenge } : {}),
                userId: lookup.userId ?? IsNull(),
            },
        });
        if (!challenge) {
            return undefined;
        }
        const result = await repo.delete({ id: challenge.id });
        // sql.js does not report affected rows; Postgres and MySQL do.
        if (result.affected === 0) {
            return undefined;
        }
        return challenge.expiresAt.getTime() < Date.now() ? undefined : challenge;
    }
}
