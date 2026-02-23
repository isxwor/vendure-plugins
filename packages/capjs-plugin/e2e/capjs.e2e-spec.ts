import { mergeConfig } from '@vendure/core';
import { SqljsInitializer, createTestEnvironment, registerInitializer } from '@vendure/testing';
import path from 'path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { initialData } from '../../../e2e-common/e2e-initial-data';
import { TEST_SETUP_TIMEOUT_MS, testConfig } from '../../../e2e-common/test-config';
import { CapjsPlugin } from '../src/plugin';

registerInitializer('sqljs', new SqljsInitializer(path.join(__dirname, '__data__')));

describe('CapjsPlugin e2e', () => {
    const { server } = createTestEnvironment(
        mergeConfig(testConfig(), {
            apiOptions: {
                port: 3061,
            },
            plugins: [CapjsPlugin.init({})],
        }),
    );

    beforeAll(async () => {
        await server.init({
            initialData,
            productsCsvPath: path.join(__dirname, 'fixtures/e2e-products.csv'),
            customerCount: 0,
        });
    }, TEST_SETUP_TIMEOUT_MS);

    afterAll(async () => {
        await server.destroy();
    });

    it('POST /cap/challenge returns a challenge payload', async () => {
        const response = await request(server.app.getHttpServer()).post('/cap/challenge').expect(201);

        expect(response.body).toMatchObject({
            token: expect.any(String),
            challenge: {
                c: expect.any(Number),
                d: expect.any(Number),
                s: expect.any(Number),
            },
        });
    });

    it('POST /cap/redeem returns 400 when token or solutions are missing', async () => {
        const response = await request(server.app.getHttpServer()).post('/cap/redeem').send({}).expect(400);

        expect(response.body).toEqual({ success: false });
    });

    it('POST /cap/redeem rejects unknown token', async () => {
        const response = await request(server.app.getHttpServer())
            .post('/cap/redeem')
            .send({ token: 'unknown-token', solutions: [0, 1, 2, 3] })
            .expect(201);

        expect(response.body.success).toBe(false);
    });
});
