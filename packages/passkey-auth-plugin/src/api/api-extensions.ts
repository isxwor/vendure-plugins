import gql from 'graphql-tag';

export const adminApiExtensions = gql`
    type Passkey implements Node {
        id: ID!
        createdAt: DateTime!
        name: String!
        """
        singleDevice, or multiDevice for a passkey synced between devices
        """
        deviceType: String!
        backedUp: Boolean!
        lastUsedAt: DateTime
    }

    type PasskeyAuthenticationOptions {
        """
        Pass back in authenticate(input: { passkey: { challengeId, response } }), with response
        being the JSON-encoded credential from navigator.credentials.get()
        """
        challengeId: ID!
        """
        PublicKeyCredentialRequestOptionsJSON, for navigator.credentials.get()
        """
        options: JSON!
    }

    extend type Query {
        """
        The passkeys of the signed-in Administrator
        """
        activeAdministratorPasskeys: [Passkey!]!
    }

    extend type Mutation {
        """
        PublicKeyCredentialCreationOptionsJSON, for navigator.credentials.create()
        """
        generatePasskeyRegistrationOptions: JSON!
        """
        Adds a passkey from the response to generatePasskeyRegistrationOptions. currentPassword is
        needed unless the plugin's requirePasswordToRegister option is off.
        """
        verifyPasskeyRegistration(response: JSON!, name: String, currentPassword: String): Passkey!
        renamePasskey(id: ID!, name: String!): Passkey!
        deletePasskey(id: ID!): Boolean!
        """
        Sign-in options; no session needed
        """
        generatePasskeyAuthenticationOptions: PasskeyAuthenticationOptions!
    }
`;
