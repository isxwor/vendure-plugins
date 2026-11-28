/* eslint-disable no-bitwise -- authenticator data flags are a bit field */
import { isoBase64URL, isoCBOR } from '@simplewebauthn/server/helpers';
import { createHash, generateKeyPairSync, KeyObject, randomBytes, sign } from 'node:crypto';


const FLAG_UP = 0x01;
const FLAG_UV = 0x04;
const FLAG_AT = 0x40;

/**
 * A software authenticator for tests: an ES256 key pair, and the registration and sign-in
 * responses a browser would return for it, with attestation `none`.
 */
export class FakeAuthenticator {
    readonly credentialId = isoBase64URL.fromBuffer(new Uint8Array(randomBytes(16)));
    counter = 0;
    private privateKey: KeyObject;
    private publicJwk: { x: string; y: string };

    constructor(
        private rpId: string,
        private origin: string,
    ) {
        const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
        this.privateKey = privateKey;
        const jwk = publicKey.export({ format: 'jwk' });
        if (!jwk.x || !jwk.y) {
            throw new Error('Could not export the public key');
        }
        this.publicJwk = { x: jwk.x, y: jwk.y };
    }

    register(options: { challenge: string }, overrides: { origin?: string; userVerified?: boolean } = {}) {
        const clientDataJSON = this.clientData('webauthn.create', options.challenge, overrides.origin);
        const coseKey = new Map<number, number | Uint8Array>([
            [1, 2], // kty: EC2
            [3, -7], // alg: ES256
            [-1, 1], // crv: P-256
            [-2, isoBase64URL.toBuffer(this.publicJwk.x)],
            [-3, isoBase64URL.toBuffer(this.publicJwk.y)],
        ]);
        const credentialIdBytes = isoBase64URL.toBuffer(this.credentialId);
        const idLength = Buffer.alloc(2);
        idLength.writeUInt16BE(credentialIdBytes.length);
        const flags = FLAG_UP | FLAG_AT | (overrides.userVerified === false ? 0 : FLAG_UV);
        const authData = Buffer.concat([
            this.authDataHeader(flags),
            Buffer.alloc(16), // aaguid
            idLength,
            Buffer.from(credentialIdBytes),
            Buffer.from(isoCBOR.encode(coseKey)),
        ]);
        const attestationObject = isoCBOR.encode(
            new Map<string, unknown>([
                ['fmt', 'none'],
                ['attStmt', new Map()],
                ['authData', new Uint8Array(authData)],
            ]) as any,
        );
        return {
            id: this.credentialId,
            rawId: this.credentialId,
            type: 'public-key',
            clientExtensionResults: {},
            response: {
                clientDataJSON: isoBase64URL.fromUTF8String(clientDataJSON),
                attestationObject: isoBase64URL.fromBuffer(attestationObject),
                transports: ['internal'],
            },
        };
    }

    /** Signs in, moving the counter on by one unless `counter` says otherwise. */
    authenticate(options: { challenge: string }, overrides: { origin?: string; counter?: number } = {}) {
        this.counter = overrides.counter ?? this.counter + 1;
        const clientDataJSON = this.clientData('webauthn.get', options.challenge, overrides.origin);
        const authData = this.authDataHeader(FLAG_UP | FLAG_UV);
        const clientDataHash = createHash('sha256').update(clientDataJSON).digest();
        const signature = sign('sha256', Buffer.concat([authData, clientDataHash]), this.privateKey);
        return {
            id: this.credentialId,
            rawId: this.credentialId,
            type: 'public-key',
            clientExtensionResults: {},
            response: {
                clientDataJSON: isoBase64URL.fromUTF8String(clientDataJSON),
                authenticatorData: isoBase64URL.fromBuffer(new Uint8Array(authData)),
                signature: isoBase64URL.fromBuffer(new Uint8Array(signature)),
            },
        };
    }

    private authDataHeader(flags: number): Buffer {
        const counter = Buffer.alloc(4);
        counter.writeUInt32BE(this.counter);
        return Buffer.concat([
            createHash('sha256').update(this.rpId).digest(),
            Buffer.from([flags]),
            counter,
        ]);
    }

    private clientData(type: string, challenge: string, origin = this.origin): string {
        return JSON.stringify({ type, challenge, origin, crossOrigin: false });
    }
}
