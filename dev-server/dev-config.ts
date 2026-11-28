import { AssetServerPlugin } from '@vendure/asset-server-plugin';
import { DashboardPlugin } from '@vendure/dashboard/plugin';
import {
    DefaultJobQueuePlugin,
    DefaultLogger,
    DefaultSearchPlugin,
    dummyPaymentHandler,
    LogLevel,
    VendureConfig,
} from '@vendure/core';
import { GraphiqlPlugin } from '@vendure/graphiql-plugin';
import 'dotenv/config';
import path from 'path';
import { DataSourceOptions } from 'typeorm';

// Import plugins for development & testing.
// Uncomment the plugins you want to work on:

import { CapjsPlugin } from '../packages/capjs-plugin';
import { PasskeyAuthPlugin } from '../packages/passkey-auth-plugin';

/**
 * Dev server config for testing plugins during development.
 *
 * Usage:
 *   1. Uncomment the plugin imports above that you want to test
 *   2. Add them to the `plugins` array below
 *   3. Run `bun run populate` (again after enabling a plugin with entities) then `bun run dev`
 *   4. For plugins with dashboard extensions, run `bun run dashboard:build` (or `dashboard:dev`)
 *      and open http://localhost:3000/dashboard
 */
export const devConfig: VendureConfig = {
    apiOptions: {
        port: 3000,
        adminApiPath: 'admin-api',
        adminApiPlayground: {
            settings: { 'request.credentials': 'include' },
        },
        adminApiDebug: true,
        shopApiPath: 'shop-api',
        shopApiPlayground: {
            settings: { 'request.credentials': 'include' },
        },
        shopApiDebug: true,
    },
    authOptions: {
        tokenMethod: ['bearer', 'cookie'] as const,
        requireVerification: false,
        cookieOptions: {
            secret: 'dev-secret',
        },
    },
    dbConnectionOptions: {
        ...getDbConfig(),
        synchronize: false,
    },
    paymentOptions: {
        paymentMethodHandlers: [dummyPaymentHandler],
    },
    logger: new DefaultLogger({ level: LogLevel.Verbose }),
    importExportOptions: {
        importAssetsDir: path.join(__dirname, 'import-assets'),
    },
    plugins: [
        GraphiqlPlugin.init(),
        AssetServerPlugin.init({
            route: 'assets',
            assetUploadDir: path.join(__dirname, 'assets'),
        }),
        DefaultSearchPlugin.init({ bufferUpdates: false, indexStockStatus: false }),
        DefaultJobQueuePlugin.init({}),
        DashboardPlugin.init({
            route: 'dashboard',
            appDir: path.join(__dirname, 'dist/dashboard'),
        }),

        // --- plugins ---
        // Uncomment plugins you want to develop/test:

        // CapjsPlugin.init({}),
        PasskeyAuthPlugin.init({ rpName: 'Vendure Plugins Dev' }),
    ],
};

function getDbConfig(): DataSourceOptions {
    const dbType = process.env.DB || 'sqlite';
    switch (dbType) {
        case 'postgres':
            console.log('Using postgres connection');
            return {
                synchronize: true,
                type: 'postgres',
                host: process.env.DB_HOST || 'localhost',
                port: Number(process.env.DB_PORT) || 5432,
                username: process.env.DB_USERNAME || 'vendure',
                password: process.env.DB_PASSWORD || 'password',
                database: process.env.DB_NAME || 'vendure-dev',
            };
        case 'mysql':
        case 'mariadb':
            console.log('Using mysql/mariadb connection');
            return {
                synchronize: true,
                type: 'mariadb',
                host: '127.0.0.1',
                port: 3306,
                username: 'vendure',
                password: 'password',
                database: 'vendure-dev',
            };
        case 'sqlite':
        default:
            console.log('Using sqlite connection');
            return {
                synchronize: true,
                type: 'better-sqlite3',
                database: path.join(__dirname, 'vendure.sqlite'),
            };
    }
}
