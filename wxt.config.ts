import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'MZ browser AI Assistant',
    description: 'Side-panel chat assistant that reads pages and acts behind confirmation gates.',
    permissions: ['storage', 'sidePanel', 'tabs', 'scripting', 'clipboardWrite'],
    host_permissions: ['<all_urls>'],
    action: {},
  },
});
