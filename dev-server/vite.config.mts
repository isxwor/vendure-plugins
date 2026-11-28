import { vendureDashboardPlugin } from '@vendure/dashboard/vite';
import path from 'path';
import { pathToFileURL } from 'url';
import { defineConfig } from 'vite';

/**
 * Builds the Vendure Dashboard with the dashboard extensions of the plugins enabled in
 * dev-config.ts. `bun run dashboard:dev` serves it with hot reload; `bun run dashboard:build`
 * writes it to dist/dashboard, which the server serves at /dashboard.
 */
export default defineConfig({
    base: '/dashboard/',
    build: {
        outDir: path.join(import.meta.dirname, 'dist/dashboard'),
    },
    plugins: [
        vendureDashboardPlugin({
            vendureConfigPath: pathToFileURL(path.join(import.meta.dirname, 'dev-config.ts')),
            api: { host: 'http://localhost', port: 3000 },
            gqlOutputPath: path.join(import.meta.dirname, 'gql'),
        }),
    ],
    resolve: {
        alias: {
            '@/gql': path.join(import.meta.dirname, 'gql/graphql.ts'),
        },
    },
});
