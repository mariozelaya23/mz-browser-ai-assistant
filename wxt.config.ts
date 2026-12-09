import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Browser AI Assistant',
    description: 'Side-panel chat assistant for the browser.',
    permissions: ['storage', 'sidePanel', 'tabs', 'scripting'],
    host_permissions: ['<all_urls>'],
    action: {},
  },
});
