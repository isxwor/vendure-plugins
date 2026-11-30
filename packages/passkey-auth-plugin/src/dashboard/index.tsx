import { defineDashboardExtension } from '@vendure/dashboard';

import { PasskeyLoginButton } from './components/passkey-login-button';
import { PasskeysBlock } from './components/passkeys-block';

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
      component: PasskeysBlock,
    },
  ],
});
