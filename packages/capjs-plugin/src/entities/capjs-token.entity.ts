import { VendureEntity } from '@vendure/core';
import { Column, DeepPartial, Entity, Index } from 'typeorm';

@Entity()
export class CapjsToken extends VendureEntity {
    constructor(input?: DeepPartial<CapjsToken>) {
        super(input);
    }

    @Index({ unique: true })
    @Column('text')
    key: string;

    @Column('bigint')
    expires: number;
}
