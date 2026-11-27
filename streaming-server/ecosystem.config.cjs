// pm2 keeps the server running 24/7 and restarts it after a crash or a reboot.
//   npx pm2 start ecosystem.config.cjs && npx pm2 save && npx pm2 startup
// Set ALLOWED_ORIGINS to your site (comma-separated for several) before starting.
module.exports = {
  apps: [
    {
      name: 'couch-stream',
      script: 'src/server.ts',
      interpreter: 'node', // needs Node >= 22.18 (runs TypeScript directly)
      cwd: __dirname,
      env: {
        HOST: '0.0.0.0',
        ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || '*',
        // UPLOAD_LIMIT_KBPS: '2000',
      },
      max_restarts: 50,
      restart_delay: 3000,
      autorestart: true,
    },
  ],
};
