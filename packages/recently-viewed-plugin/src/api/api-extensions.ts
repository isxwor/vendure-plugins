import gql from 'graphql-tag';

const sharedApiExtensions = gql`
    type RecentlyViewed implements Node {
        id: ID!
        createdAt: DateTime!
        updatedAt: DateTime!
        productVariant: ProductVariant!
        lastViewedAt: DateTime!
    }

    type RecentlyViewedList implements PaginatedList {
        items: [RecentlyViewed!]!
        totalItems: Int!
    }

    input RecentlyViewedListOptions
`;

export const shopApiExtensions = gql`
    ${sharedApiExtensions}

    extend type Query {
        recentlyViewedProducts(options: RecentlyViewedListOptions): RecentlyViewedList!
    }

    extend type Mutation {
        """
        Creates a RecentlyViewed record for the given ProductVariant ID.
        If a record already exists for the current Customer and ProductVariant,
        its lastViewedAt timestamp is updated to the current time.
        """
        createRecentlyViewedProduct(productVariantId: ID!): RecentlyViewed!
        """
        Removes a RecentlyViewed record by its id or product variant id.
        If neither 'id' nor 'productVariantId' is specified, an error will result.
        """
        deleteRecentlyViewedProduct(id: ID, productVariantId: ID): DeletionResponse!
        deleteAllRecentlyViewedProducts: DeletionResponse!
    }
`;

export const adminApiExtensions = gql`
    ${sharedApiExtensions}

    extend type Query {
        recentlyViewedProducts(customerId: ID!, options: RecentlyViewedListOptions): RecentlyViewedList!
    }
`;
