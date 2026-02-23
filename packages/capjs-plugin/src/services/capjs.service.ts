import Cap from '@cap.js/server';
import { Injectable } from '@nestjs/common';
import { TransactionalConnection } from '@vendure/core';

import { CapjsChallenge } from '../entities/capjs-challenges.entity';
import { CapjsToken } from '../entities/capjs-token.entity';

@Injectable()
export class CapjsService {
    private cap: Cap;

    constructor(private connection: TransactionalConnection) {
        this.cap = new Cap({
            storage: {
                challenges: {
                    store: async (token: string, challengeData: any) => {
                        await this.connection.rawConnection.getRepository(CapjsChallenge).save({
                            token,
                            data: JSON.stringify(challengeData),
                            expires: challengeData.expires,
                        });
                    },
                    read: async (token: string) => {
                        const challenge = await this.connection.rawConnection
                            .getRepository(CapjsChallenge)
                            .createQueryBuilder('challenge')
                            .where('challenge.token = :token', { token })
                            .andWhere('challenge.expires > :now', { now: Date.now() })
                            .getOne();

                        if (!challenge) {
                            return null;
                        }

                        return {
                            challenge: JSON.parse(challenge.data),
                            expires: challenge.expires,
                        };
                    },
                    delete: async (token: string) => {
                        await this.connection.rawConnection.getRepository(CapjsChallenge).delete({ token });
                    },
                    deleteExpired: async () => {
                        await this.connection.rawConnection
                            .getRepository(CapjsChallenge)
                            .createQueryBuilder()
                            .delete()
                            .where('expires <= :now', { now: Date.now() })
                            .execute();
                    },
                },
                tokens: {
                    store: async (tokenKey: string, expires: number) => {
                        await this.connection.rawConnection.getRepository(CapjsToken).save({
                            key: tokenKey,
                            expires,
                        });
                    },
                    get: async (tokenKey: string) => {
                        const token = await this.connection.rawConnection
                            .getRepository(CapjsToken)
                            .createQueryBuilder('token')
                            .where('token.key = :key', { key: tokenKey })
                            .andWhere('token.expires > :now', { now: Date.now() })
                            .getOne();

                        if (!token) {
                            return null;
                        }

                        return token.expires;
                    },
                    delete: async (tokenKey: string) => {
                        await this.connection.rawConnection
                            .getRepository(CapjsToken)
                            .delete({ key: tokenKey });
                    },
                    deleteExpired: async () => {
                        await this.connection.rawConnection
                            .getRepository(CapjsToken)
                            .createQueryBuilder()
                            .delete()
                            .where('expires <= :now', { now: Date.now() })
                            .execute();
                    },
                },
            },
        });
    }

    createChallenge() {
        return this.cap.createChallenge();
    }

    redeemChallenge(token: string, solutions: number[]) {
        return this.cap.redeemChallenge({ token, solutions });
    }

    validateToken(token: string) {
        return this.cap.validateToken(token);
    }

    cleanup() {
        return this.cap.cleanup();
    }
}
