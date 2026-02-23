import { Customer, DeepPartial, EntityId, ID, ProductVariant, VendureEntity } from '@vendure/core';
import { Column, Entity, Index, JoinColumn, ManyToOne, OneToOne } from 'typeorm';

@Entity()
export class RecentlyViewed extends VendureEntity {
    constructor(input?: DeepPartial<RecentlyViewed>) {
        super(input);
    }

    @EntityId()
    @Index()
    customerId: ID;

    @ManyToOne(() => Customer)
    @JoinColumn({ name: 'customerId' })
    customer: Customer;

    @EntityId()
    productVariantId: ID;

    @OneToOne(() => ProductVariant)
    @JoinColumn({ name: 'productVariantId' })
    productVariant: ProductVariant;

    @Column({ type: 'timestamptz' })
    lastViewedAt: Date;
}
