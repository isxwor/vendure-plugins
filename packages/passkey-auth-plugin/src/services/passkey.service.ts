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
    ForbiddenError,
    ID,
    Logger,
    NATIVE_AUTH_STRATEGY_NAME,
    NativeAuthenticationStrategy,
    RequestContext,
    TransactionalConnection,
    User,
    UserInputError,
} from '@vendure/core';
import { IsNull, LessThan } from 'typeorm';

import { loggerCtx, PASSKEY_AUTH_PLUGIN_OPTIONS } from '../constants';
import { PasskeyChallenge } from '../entities/passkey-challenge.entity';
import { PasskeyCredential } from '../entities/passkey-credential.entity';
import { PasskeyChallengeType, ResolvedPasskeyAuthPluginOptions } from '../types';

import { RelyingParty, resolveRelyingParty } from './relying-party';

const MAX_NAME_LENGTH = 100;

/**
 * Issues passkey registration and sign-in options, verifies the browser's responses, and manages
 * the signed-in User's passkeys. Every method that takes no User acts on `ctx.activeUserId`.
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
    ) {}

    /** The passkeys of the signed-in User, newest first. */
    async findOwn(ctx: RequestContext): Promise<PasskeyCredential[]> {
        const userId = this.requireUserId(ctx);
        return this.credentials(ctx).find({ where: { userId }, order: { createdAt: 'DESC' } });
    }

    async generateRegistrationOptions(ctx: RequestContext): Promise<PublicKeyCredentialCreationOptionsJSON> {
        const userId = this.requireUserId(ctx);
        const administrator = await this.administratorService.findOneByUserId(ctx, userId);
        if (!administrator) {
            throw new ForbiddenError();
        }
        const rp = this.requireRelyingParty(ctx);
        const existing = await this.credentials(ctx).find({ where: { userId, rpId: rp.rpId } });

        const options = await generateRegistrationOptions({
            rpName: this.options.rpName,
            rpID: rp.rpId,
            userName: administrator.emailAddress,
            userDisplayName: `${administrator.firstName} ${administrator.lastName}`.trim(),
            userID: isoUint8Array.fromUTF8String(String(userId)),
            attestationType: 'none',
            excludeCredentials: existing.map(c => ({
                id: c.credentialId,
                transports: c.transports ?? undefined,
            })),
            authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        });
        await this.saveChallenge(ctx, options.challenge, 'registration', rp, userId);
        return options;
    }

    async verifyRegistration(
        ctx: RequestContext,
        response: RegistrationResponseJSON,
        name: string | undefined | null,
        currentPassword: string | undefined | null,
    ): Promise<PasskeyCredential> {
        const userId = this.requireUserId(ctx);
        if (this.options.requirePasswordToRegister) {
            const passwordOk =
                !!currentPassword &&
                (await this.nativeStrategy().verifyUserPassword(ctx, userId, currentPassword));
            if (!passwordOk) {
                throw new UserInputError('The current password is incorrect');
            }
        }

        const challenge = await this.takeChallenge(ctx, 'registration', {
            challenge: this.challengeOf(response),
            userId,
        });
        if (!challenge) {
            throw new UserInputError('The passkey request has expired. Please try again.');
        }

        let verification;
        try {
            verification = await verifyRegistrationResponse({
                response,
                expectedChallenge: challenge.challenge,
                expectedOrigin: challenge.origin,
                expectedRPID: challenge.rpId,
                requireUserVerification: true,
            });
        } catch (e: any) {
            Logger.warn(`Passkey registration failed for user ${userId}: ${e?.message}`, loggerCtx);
            throw new UserInputError('The passkey could not be verified');
        }
        if (!verification.verified) {
            throw new UserInputError('The passkey could not be verified');
        }

        const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
        const existing = await this.credentials(ctx).findOne({ where: { credentialId: credential.id } });
        if (existing) {
            throw new UserInputError('This passkey is already registered');
        }
        return this.credentials(ctx).save(
            new PasskeyCredential({
                credentialId: credential.id,
                userId,
                publicKey: isoBase64URL.fromBuffer(credential.publicKey),
                counter: credential.counter,
                transports: response.response.transports ?? credential.transports ?? null,
                deviceType: credentialDeviceType,
                backedUp: credentialBackedUp,
                rpId: challenge.rpId,
                name: this.cleanName(name) ?? 'Passkey',
                lastUsedAt: null,
            }),
        );
    }

    async rename(ctx: RequestContext, id: ID, name: string): Promise<PasskeyCredential> {
        const credential = await this.findOwnById(ctx, id);
        const cleaned = this.cleanName(name);
        if (!cleaned) {
            throw new UserInputError('The name must not be empty');
        }
        credential.name = cleaned;
        return this.credentials(ctx).save(credential);
    }

    async delete(ctx: RequestContext, id: ID): Promise<boolean> {
        const credential = await this.findOwnById(ctx, id);
        await this.credentials(ctx).remove(credential);
        return true;
    }

    async deleteAllForUser(ctx: RequestContext, userId: ID): Promise<void> {
        await this.credentials(ctx).delete({ userId });
    }

    async generateAuthenticationOptions(
        ctx: RequestContext,
    ): Promise<{ challengeId: ID; options: PublicKeyCredentialRequestOptionsJSON }> {
        const rp = this.requireRelyingParty(ctx);
        // No allowCredentials: the authenticator offers the passkeys it holds for this host,
        // so the User does not have to type a username first.
        const options = await generateAuthenticationOptions({ rpID: rp.rpId, userVerification: 'required' });
        const challenge = await this.saveChallenge(ctx, options.challenge, 'authentication', rp, null);
        return { challengeId: challenge.id, options };
    }

    /**
     * Checks a sign-in response. Returns the User it belongs to, or `false` when the passkey,
     * challenge or signature does not check out. The challenge is used up either way.
     */
    async verifyAuthentication(
        ctx: RequestContext,
        challengeId: ID,
        response: AuthenticationResponseJSON,
    ): Promise<User | false> {
        const challenge = await this.takeChallenge(ctx, 'authentication', { id: challengeId });
        if (!challenge) {
            return false;
        }
        const credential = await this.credentials(ctx).findOne({
            where: { credentialId: response?.id, rpId: challenge.rpId },
            relations: { user: true },
        });
        if (!credential || credential.user.deletedAt) {
            return false;
        }
        const administrator = await this.administratorService.findOneByUserId(ctx, credential.userId);
        if (!administrator) {
            return false;
        }

        let verification;
        try {
            verification = await verifyAuthenticationResponse({
                response,
                expectedChallenge: challenge.challenge,
                expectedOrigin: challenge.origin,
                expectedRPID: challenge.rpId,
                credential: {
                    id: credential.credentialId,
                    publicKey: isoBase64URL.toBuffer(credential.publicKey),
                    counter: credential.counter,
                    transports: credential.transports ?? undefined,
                },
                requireUserVerification: true,
            });
        } catch (e: any) {
            Logger.warn(`Passkey sign-in failed for credential ${credential.id}: ${e?.message}`, loggerCtx);
            return false;
        }
        if (!verification.verified) {
            return false;
        }

        credential.counter = verification.authenticationInfo.newCounter;
        credential.backedUp = verification.authenticationInfo.credentialBackedUp;
        credential.lastUsedAt = new Date();
        await this.credentials(ctx).save(credential);
        return credential.user;
    }

    private async findOwnById(ctx: RequestContext, id: ID): Promise<PasskeyCredential> {
        const userId = this.requireUserId(ctx);
        const credential = await this.credentials(ctx).findOne({ where: { id, userId } });
        if (!credential) {
            // Someone else's passkey is reported the same as a missing one.
            throw new EntityNotFoundError('PasskeyCredential', id);
        }
        return credential;
    }

    private async saveChallenge(
        ctx: RequestContext,
        value: string,
        type: PasskeyChallengeType,
        rp: RelyingParty,
        userId: ID | null,
    ): Promise<PasskeyChallenge> {
        const repo = this.connection.getRepository(ctx, PasskeyChallenge);
        await repo.delete({ expiresAt: LessThan(new Date()) });
        return repo.save(
            new PasskeyChallenge({
                challenge: value,
                type,
                userId,
                rpId: rp.rpId,
                origin: rp.origin,
                expiresAt: new Date(Date.now() + this.options.challengeTtlMs),
            }),
        );
    }

    /**
     * Finds an unexpired challenge and deletes it, so it cannot be used twice. When two requests
     * race for the same challenge, only the one whose delete removed the row gets it.
     */
    private async takeChallenge(
        ctx: RequestContext,
        type: PasskeyChallengeType,
        where: { id?: ID; challenge?: string; userId?: ID },
    ): Promise<PasskeyChallenge | undefined> {
        if (where.id == null && !where.challenge) {
            return undefined;
        }
        const repo = this.connection.getRepository(ctx, PasskeyChallenge);
        const challenge = await repo.findOne({
            where: {
                type,
                ...(where.id != null ? { id: where.id } : {}),
                ...(where.challenge ? { challenge: where.challenge } : {}),
                userId: where.userId ?? IsNull(),
            },
        });
        if (!challenge) {
            return undefined;
        }
        const result = await repo.delete({ id: challenge.id });
        // sql.js does not report affected rows; Postgres does.
        if (result.affected === 0) {
            return undefined;
        }
        if (challenge.expiresAt.getTime() < Date.now()) {
            return undefined;
        }
        return challenge;
    }

    private challengeOf(response: RegistrationResponseJSON): string | undefined {
        try {
            return decodeClientDataJSON(response.response.clientDataJSON).challenge;
        } catch {
            return undefined;
        }
    }

    private requireRelyingParty(ctx: RequestContext): RelyingParty {
        const rp = resolveRelyingParty(ctx.req, this.options.origins);
        if (!rp) {
            throw new ForbiddenError();
        }
        return rp;
    }

    private requireUserId(ctx: RequestContext): ID {
        if (ctx.activeUserId == null) {
            throw new ForbiddenError();
        }
        return ctx.activeUserId;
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

    private cleanName(name: string | undefined | null): string | undefined {
        const trimmed = name?.trim().slice(0, MAX_NAME_LENGTH);
        return trimmed || undefined;
    }

    private credentials(ctx: RequestContext) {
        return this.connection.getRepository(ctx, PasskeyCredential);
    }
}
