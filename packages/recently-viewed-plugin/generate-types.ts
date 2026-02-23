import path from 'path';

import { generateTypes } from '../../utils/generate-types';

import { RecentlyViewedPlugin } from './src/plugin';

require('dotenv').config({ path: path.join(__dirname, '../dev-server/.env') });

generateTypes(
    {
        plugins: [RecentlyViewedPlugin.init({})],
    },
    {
        pluginDir: __dirname,
        e2e: false,
        ui: false,
    },
)
    .then(() => process.exit(0))
    .catch(err => {
        process.exit(1);
    });
