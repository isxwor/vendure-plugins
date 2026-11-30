import { DeepPartial, EntityId, ID, User, VendureEntity } from '@vendure/core';
import { Column, Entity, Index, ManyToOne } from 'typeorm';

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

    /** The random challenge sent to the browser, base64url. */
    @Index({ unique: true })
    @Column('varchar')
    challenge: string;

    @Column('varchar')
    type: PasskeyChallengeType;

    /**
     * The User adding a passkey. Unset for sign-in, where the User is not known yet.
     * `user` and `userId` map to the same `userId` column: the relation adds the foreign key,
     * the id gives the column without a join.
     */
    @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: true })
    user: User | null;

    @EntityId({ nullable: true })
    userId: ID | null;

    /**
     * The exact origin the options were issued for. The relying party ID is its host name, so it
     * is derived rather than stored.
     */
    @Column('varchar')
    origin: string;

    @Index()
    @Column({ type: Date })
    expiresAt: Date;
}
