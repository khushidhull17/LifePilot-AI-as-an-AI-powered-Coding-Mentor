import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env, isAiConfigured } from './config/env.js';
import { getAiStatus } from './services/aiGateway.js';
import { ensureBillingDefaults } from './services/billingService.js';

async function start() {
  await connectDB(env.mongoUri);
  await ensureBillingDefaults();

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`LifePilot API running on http://localhost:${env.port}`);
    const ai = getAiStatus();
    if (ai.configured) {
      const fallbacks = ai.fallbacks.map((provider) => provider.label).join(', ');
      console.log(
        `AI provider: ${ai.label} (${ai.model})${fallbacks ? ` • fallbacks: ${fallbacks}` : ''}`
      );
    } else {
      console.warn(
        'AI features are disabled: add TOKEN_ROUTER_API_KEY (or another provider key) to server/.env to enable roadmap generation, mentor chat, debugging and project ideas.'
      );
    }
  });

  const shutdown = async (signal) => {
    console.log(`\n${signal} received. Closing server...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (error) => {
    console.error('Unhandled promise rejection:', error);
  });
}

start().catch((error) => {
  console.error('Failed to start LifePilot API:', error.message);
  process.exit(1);
});
