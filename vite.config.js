import net from 'node:net'
import { defineConfig } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'

let cachedMapServerUp = null;
let cachedAt = 0;
let inflightCheck = null;

function isLocalMapServerUp() {
  const now = Date.now();
  if (cachedMapServerUp !== null && now - cachedAt < 5000) {
    return Promise.resolve(cachedMapServerUp);
  }
  if (inflightCheck) return inflightCheck;

  inflightCheck = new Promise((resolve) => {
    const socket = net.createConnection({ port: 80, host: 'localhost' });
    const finish = (up) => {
      cachedMapServerUp = up;
      cachedAt = Date.now();
      inflightCheck = null;
      socket.destroy();
      resolve(up);
    };
    socket.setTimeout(150);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });

  return inflightCheck;
}

const localMapServerProxy = {
  target: 'http://localhost',
  changeOrigin: true,
  async bypass() {
    const up = await isLocalMapServerUp();
    return up ? undefined : false;
  },
};

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  base: mode === "production" ? "/v2/" : "/",
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss()

  ],
  // Development only: send MapServer and MapCache requests to Apache (MS4W) on port 80
  server: {
    proxy: {
      '^/lms(\\?.*)?$': localMapServerProxy,
      '/mapcache': localMapServerProxy,
    },
  },
}));
