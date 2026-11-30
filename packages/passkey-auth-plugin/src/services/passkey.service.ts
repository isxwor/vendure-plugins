import { Inject, Injectable } from '@nestjs/common';
import {
    generateAuthenticationOptions,
    generateRegistrationOptions,
    verifyAuthenticationResponse,
    verifyRegistrationResponse,
    type AuthenticationResponseJSON,
    type PublicKeyCredentialCreationOptionsJSON,
    type PublicKeyCredentialRequestOptionsJSON,
    type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { decodeClientDataJSON, isoBase64URL, isoUint8Array } from '@simplewebauthn/server/helpers';
import {
    AdministratorService,
    ConfigService,
    EntityNotFoundError,
    EventBus,
    ForbiddenError,
    ID,
    Logger,
    NATIVE_AUTH_STRATEGY_NAME,
    NativeAuthenticationStrategy,
    patchEntity,
    RequestContext,
    TransactionalConnection,
    User,
    UserInputError,
} from '@vendure/core';

import { loggerCtx, PASSKEY_AUTH_PLUGIN_OPTIONS } from '../constants';
import { PasskeyCredential } from '../entities/passkey-credential.entity';
import { PasskeyEvent } from '../passkey.event';
import { RegisterPasskeyInput, ResolvedPasskeyAuthPluginOptions, UpdatePasskeyInput } from '../types';

import { PasskeyChallengeService } from './passkey-challenge.service';
import { RelyingParty, relyingPartyFromOrigin, resolveRelyingParty } from './relying-party';

const MAX_NAME_LENGTH = 100;
const DEFAULT_NAME = 'Passkey';

/**
 * Manages Users' passkeys and runs the WebAuthn ceremonies: registration (adding a passkey) and
 * authentication (signing in with one).
 *
 * Methods that act on a User's passkeys take that User's id and only ever touch their rows; the
 * Admin API passes the signed-in User's id.
 *
 * @category Services
 */
@Injectable()
export class PasskeyService {
    /** @internal */
    constructor(
        @Inject(PASSKEY_AUTH_PLUGIN_OPTIONS) private options: ResolvedPasskeyAuthPluginOptions,
        private connection: TransactionalConnection,
        private administratorService: AdministratorService,
        private configService: ConfigService,
        private eventBus: EventBus,
        private challengeService: PasskeyChallengeService,
    ) {}

    /** A User's passkeys, newest first. */
    findAllByUserId(ctx: RequestContext, userId: ID): Promise<PasskeyCredential[]> {
        return this.repository(ctx).find({ where: { userId }, order: { createdAt: 'DESC' } });
    }

    /** Options for `navigator.credentials.create()`. The User must be an Administrator. */
    async generateRegistrationOptions(
        ctx: RequestContext,
        userId: ID,
    ): Promise<PublicKeyCredentialCreationOptionsJSON> {
        const administrator = await this.administratorService.findOneByUserId(ctx, userId);
        if (!administrator) {
            throw new ForbiddenError();
        }
        const rp = this.requestRelyingParty(ctx);
        const existing = await this.repository(ctx).find({ where: { userId, rpId: rp.rpId } });

        const options = await generateRegistrationOptions({
            rpName: this.options.rpName,
            rpID: rp.rpId,
            userName: administrator.emailAddress,
            userDisplayName: `${administrator.firstName} ${administrator.lastName}`.trim(),
            userID: isoUint8Array.fromUTF8String(String(userId)),
            attestationType: 'none',
            excludeCredentials: existing.map(c => ({ id: c.credentialId, transports: c.transports ?? undefined })),
            authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        });
        await this.challengeService.issue(ctx, {
            challenge: options.challenge,
            type: 'registration',
            origin: rp.origin,
            userId,
        });
        return options;
    }

    /** Verifies the browser's response to the registration options and stores the passkey. */
    async register(ctx: RequestContext, userId: ID, input: RegisterPasskeyInput): Promise<PasskeyCredential> {
        await this.assertCurrentPassword(ctx, userId, input.currentPassword);

        const challenge = await this.challengeService.consume(ctx, 'registration', {
            challenge: challengeOf(input.response),
            userId,
        });
        if (!challenge) {
            throw new UserInputError('The passkey request has expired. Please try again.');
        }
        const rp = relyingPartyFromOrigin(challenge.origin);

        const verification = await verifyRegistrationResponse({
            response: input.response,
            expectedChallenge: challenge.challenge,
            expectedOrigin: rp.origin,
            expectedRPID: rp.rpId,
            requireUserVerification: true,
        }).catch((e: Error) => {
            Logger.warn(`Passkey registration failed for user ${userId}: ${e.message}`, loggerCtx);
            return undefined;
        });
        if (!verification?.verified) {
            throw new UserInputError('The passkey could not be verified');
        }

        const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
        if (await this.repository(ctx).exists({ where: { credentialId: credential.id } })) {
            throw new UserInputError('This passkey is already registered');
        }
        const name = cleanName(input.name) ?? DEFAULT_NAME;
        const passkey = await this.repository(ctx).save(
            new PasskeyCredential({
                credentialId: credential.id,
                userId,
                publicKey: isoBase64URL.fromBuffer(credential.publicKey),
                counter: credential.counter,
                transports: input.response.response.transports ?? credential.transports ?? null,
                deviceType: credentialDeviceType,
                backedUp: credentialBackedUp,
                rpId: rp.rpId,
                name,
                lastUsedAt: null,
            }),
        );
        await this.eventBus.publish(new PasskeyEvent(ctx, passkey, 'created', { name }));
        return passkey;
    }

    /** Renames one of a User's passkeys. */
    async update(ctx: RequestContext, userId: ID, input: UpdatePasskeyInput): Promise<PasskeyCredential> {
        const name = cleanName(input.name);
        if (!name) {
            throw new UserInputError('The name must not be empty');
        }
        const passkey = await this.getOwned(ctx, userId, input.id);
        const updated = await this.repository(ctx).save(patchEntity(passkey, { name }));
        await this.eventBus.publish(new PasskeyEvent(ctx, updated, 'updated', { name }));
        return updated;
    }

    /** Deletes one of a User's passkeys. */
    async delete(ctx: RequestContext, userId: ID, id: ID): Promise<void> {
        const passkey = await this.getOwned(ctx, userId, id);
        // remove() clears the id, so keep a copy for the event.
        const deleted = new PasskeyCredential(passkey);
        await this.repository(ctx).remove(passkey);
        await this.eventBus.publish(new PasskeyEvent(ctx, deleted, 'deleted', id));
    }

    /** Deletes all of a User's passkeys, without publishing events. */
    async deleteAllByUserId(ctx: RequestContext, userId: ID): Promise<void> {
        await this.repository(ctx).delete({ userId });
    }

    /**
     * Options for `navigator.credentials.get()`, and the challenge id to send back with the
     * response. No User is needed: the authenticator offers the passkeys it holds for this host.
     */
    async generateAuthenticationOptions(
        ctx: RequestContext,
    ): Promise<{ challengeId: ID; options: PublicKeyCredentialRequestOptionsJSON }> {
        const rp = this.requestRelyingParty(ctx);
        const options = await generateAuthenticationOptions({ rpID: rp.rpId, userVerification: 'required' });
        const challenge = await this.challengeService.issue(ctx, {
            challenge: options.challenge,
            type: 'authentication',
            origin: rp.origin,
            userId: null,
        });
        return { challengeId: challenge.id, options };
    }

    /**
     * Verifies a sign-in response. Returns the User the passkey belongs to, or `false` when the
     * challenge, passkey or signature does not check out. The challenge is used up either way.
     */
    async authenticate(
        ctx: RequestContext,
        challengeId: ID,
        response: AuthenticationResponseJSON,
    ): Promise<User | false> {
        const challenge = await this.challengeService.consume(ctx, 'authentication', {
            id: challengeId,
            userId: null,
        });
        if (!challenge) {
            return false;
        }
        const rp = relyingPartyFromOrigin(challenge.origin);
        const passkey = await this.repository(ctx).findOne({
            where: { credentialId: response?.id, rpId: rp.rpId },
            relations: { user: true },
        });
        if (!passkey || passkey.user.deletedAt) {
            return false;
        }
        if (!(await this.administratorService.findOneByUserId(ctx, passkey.userId))) {
            return false;
        }

        const verification = await verifyAuthenticationResponse({
            response,
            expectedChallenge: challenge.challenge,
            expectedOrigin: rp.origin,
            expectedRPID: rp.rpId,
            credential: {
                id: passkey.credentialId,
                publicKey: isoBase64URL.toBuffer(passkey.publicKey),
                counter: passkey.counter,
                transports: passkey.transports ?? undefined,
            },
            requireUserVerification: true,
        }).catch((e: Error) => {
            Logger.warn(`Passkey sign-in failed for passkey ${passkey.id}: ${e.message}`, loggerCtx);
            return undefined;
        });
        if (!verification?.verified) {
            return false;
        }

        await this.repository(ctx).save(
            patchEntity(passkey, {
                counter: verification.authenticationInfo.newCounter,
                backedUp: verification.authenticationInfo.credentialBackedUp,
                lastUsedAt: new Date(),
            }),
        );
        return passkey.user;
    }

    private async getOwned(ctx: RequestContext, userId: ID, id: ID): Promise<PasskeyCredential> {
        const passkey = await this.repository(ctx).findOne({ where: { id, userId } });
        if (!passkey) {
            // Someone else's passkey is reported the same as a missing one.
            throw new EntityNotFoundError('PasskeyCredential', id);
        }
        return passkey;
    }

    private async assertCurrentPassword(ctx: RequestContext, userId: ID, password?: string | null) {
        if (!this.options.requirePasswordToRegister) {
            return;
        }
        const ok = !!password && (await this.nativeStrategy().verifyUserPassword(ctx, userId, password));
        if (!ok) {
            throw new UserInputError('The current password is incorrect');
        }
    }

    private requestRelyingParty(ctx: RequestContext): RelyingParty {
        const rp = resolveRelyingParty(ctx.req, this.options.origins);
        if (!rp) {
            throw new ForbiddenError();
        }
        return rp;
    }

    /**
     * The `native` strategy, found by name: another plugin may have wrapped it (e.g. for two-factor
     * authentication), so it is not necessarily a NativeAuthenticationStrategy instance.
     */
    private nativeStrategy(): Pick<NativeAuthenticationStrategy, 'verifyUserPassword'> {
        const strategy = this.configService.authOptions.adminAuthenticationStrategy.find(
            s => s.name === NATIVE_AUTH_STRATEGY_NAME,
        ) as Partial<Pick<NativeAuthenticationStrategy, 'verifyUserPassword'>> | undefined;
        if (typeof strategy?.verifyUserPassword !== 'function') {
            throw new UserInputError('Password sign-in is not enabled, so the password cannot be checked');
        }
        return strategy as Pick<NativeAuthenticationStrategy, 'verifyUserPassword'>;
    }

    private repository(ctx: RequestContext) {
        return this.connection.getRepository(ctx, PasskeyCredential);
    }
}

function challengeOf(response: RegistrationResponseJSON): string | undefined {
    try {
        return decodeClientDataJSON(response.response.clientDataJSON).challenge;
    } catch {
        return undefined;
    }
}

function cleanName(name: string | null | undefined): string | undefined {
    return name?.trim().slice(0, MAX_NAME_LENGTH) || undefined;
}
