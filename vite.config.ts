import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_SUPABASE_');
  const url = URL.parse(env.VITE_SUPABASE_URL ?? '');
  const local = url?.hostname === '127.0.0.1' || url?.hostname === 'localhost';
  const key = env.VITE_SUPABASE_ANON_KEY ?? '';
  if (!url || url.username || url.password || url.search || url.hash ||
      (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))) {
    throw new Error('Set VITE_SUPABASE_URL to an HTTPS Supabase URL or the local Supabase URL.');
  }
  if (!isPublicKey(key)) {
    throw new Error('Set VITE_SUPABASE_ANON_KEY to a Supabase publishable key or legacy anon key.');
  }

  return {
    plugins: [react()],
    envPrefix: [],
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(url.href),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(key),
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      allowedHosts: ['maab.com'],
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/backup/**', '**/supabase/**'] },
    },
    preview: {
      allowedHosts: ['maab.com'],
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
              { name: 'icons', test: /node_modules[\\/]lucide-react[\\/]/ },
              { name: 'react-vendor', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            ],
          },
        },
      },
    },
  };
});

function isPublicKey(key: string) {
  if (/^sb_publishable_[\w-]+$/.test(key)) return true;
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) return false;
  try {
    return JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role === 'anon';
  } catch {
    return false;
  }
}
