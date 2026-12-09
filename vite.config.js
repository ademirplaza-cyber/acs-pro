import { defineConfig } from 'vite';
export default defineConfig({build:{sourcemap:false,rollupOptions:{input:{recovery:'index.html',pilot:'painel.html'}}}});
