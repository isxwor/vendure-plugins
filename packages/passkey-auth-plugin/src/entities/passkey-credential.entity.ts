import { DeepPartial, EntityId, ID, User, VendureEntity } from '@vendure/core';
import { Column, Entity, Index, ManyToOne } from 'typeorm';

/**
 * A passkey registered by a User. Only the public key is stored: the private key never
 * leaves the authenticator, so these rows hold nothing that signs anyone in.
 *
 * @category Entities
 */
@Entity()
export class PasskeyCredential extends VendureEntity {
    constructor(input?: DeepPartial<PasskeyCredential>) {
        super(input);
    }

    /** The WebAuthn credential ID, base64url. Sign-in looks the passkey up by it. */
    @Index({ unique: true })
    @Column('varchar')
    credentialId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
    user: User;

    @Index()
    @EntityId()
    userId: ID;

    /** The COSE-encoded public key, base64url. */
    @Column('text')
    publicKey: string;

    /** The authenticator's signature counter, used to detect a cloned authenticator. */
    @Column('int', { default: 0 })
    counter: number;

    @Column('simple-json', { nullable: true })
    transports: string[] | null;

    /** `singleDevice` or `multiDevice` (a synced passkey). */
    @Column('varchar')
    deviceType: string;

    @Column('boolean', { default: false })
    backedUp: boolean;

    /** The relying party ID (host name) the passkey is bound to. */
    @Column('varchar')
    rpId: string;

    @Column('varchar')
    name: string;

    @Column({ type: Date, nullable: true })
    lastUsedAt: Date | null;
}
