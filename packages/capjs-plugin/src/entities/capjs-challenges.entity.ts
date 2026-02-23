import { VendureEntity } from '@vendure/core';
import { Column, DeepPartial, Entity, Index } from 'typeorm';

@Entity()
export class CapjsChallenge extends VendureEntity {
    constructor(input?: DeepPartial<CapjsChallenge>) {
        super(input);
    }

    @Index({ unique: true })
    @Column('text')
    token: string;

    @Column('text')
    data: string;

    @Column('bigint')
    expires: number;
}
