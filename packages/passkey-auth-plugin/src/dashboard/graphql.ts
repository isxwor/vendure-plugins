import { graphql, ResultOf } from '@/gql';

export const passkeyFields = graphql(`
    fragment PasskeyFields on Passkey {
        id
        createdAt
        name
        deviceType
        backedUp
        lastUsedAt
    }
`);

export const activeAdministratorPasskeysDocument = graphql(
    `
        query ActiveAdministratorPasskeys {
            activeAdministratorPasskeys {
                ...PasskeyFields
            }
        }
    `,
    [passkeyFields],
);

export const generatePasskeyRegistrationOptionsDocument = graphql(`
    mutation GeneratePasskeyRegistrationOptions {
        generatePasskeyRegistrationOptions
    }
`);

export const verifyPasskeyRegistrationDocument = graphql(
    `
        mutation VerifyPasskeyRegistration($response: JSON!, $name: String, $currentPassword: String) {
            verifyPasskeyRegistration(response: $response, name: $name, currentPassword: $currentPassword) {
                ...PasskeyFields
            }
        }
    `,
    [passkeyFields],
);

export const renamePasskeyDocument = graphql(`
    mutation RenamePasskey($id: ID!, $name: String!) {
        renamePasskey(id: $id, name: $name) {
            id
            name
        }
    }
`);

export const deletePasskeyDocument = graphql(`
    mutation DeletePasskey($id: ID!) {
        deletePasskey(id: $id)
    }
`);

export const generatePasskeyAuthenticationOptionsDocument = graphql(`
    mutation GeneratePasskeyAuthenticationOptions {
        generatePasskeyAuthenticationOptions {
            challengeId
            options
        }
    }
`);

export const authenticateWithPasskeyDocument = graphql(`
    mutation AuthenticateWithPasskey($challengeId: ID!, $response: String!) {
        authenticate(input: { passkey: { challengeId: $challengeId, response: $response } }) {
            __typename
            ... on CurrentUser {
                id
            }
            ... on ErrorResult {
                errorCode
                message
            }
        }
    }
`);

export type Passkey = ResultOf<typeof passkeyFields>;
