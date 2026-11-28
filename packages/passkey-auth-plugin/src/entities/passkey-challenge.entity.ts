import { DeepPartial, EntityId, ID, VendureEntity } from '@vendure/core';
import { Column, Entity, Index } from 'typeorm';

import { PasskeyChallengeType } from '../types';

/**
 * A challenge issued with registration or sign-in options. Each one is used at most once and
 * expires after `challengeTtlMs`. Stored in the database so that every server instance sees it.
 *
 * @category Entities
 */
@Entity()
export class PasskeyChallenge extends VendureEntity {
    constructor(input?: DeepPartial<PasskeyChallenge>) {
        super(input);
    }

    @Column('varchar')
    challenge: string;

    @Column('varchar')
    type: PasskeyChallengeType;

    /** The User adding a passkey. Unset for sign-in, where the User is not known yet. */
    @EntityId({ nullable: true })
    userId: ID | null;

    @Column('varchar')
    rpId: string;

    @Column('varchar')
    origin: string;

    @Index()
    @Column({ type: Date })
    expiresAt: Date;
}
