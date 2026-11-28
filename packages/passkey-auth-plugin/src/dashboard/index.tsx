import { defineDashboardExtension } from '@vendure/dashboard';

import { PasskeyLoginButton } from './passkey-login-button';
import { PasskeyManagerBlock } from './passkey-manager-block';

defineDashboardExtension({
  login: {
    afterForm: { component: PasskeyLoginButton },
  },
  pageBlocks: [
    {
      id: 'passkeys',
      title: 'Passkeys',
      location: {
        pageId: 'profile',
        column: 'side',
        position: { blockId: 'auth-methods', order: 'after' },
      },
      component: PasskeyManagerBlock,
    },
  ],
});
