import { createApp } from './app.js';
import { env, validateProductionEnv } from './config/env.js';
import { prisma } from '@leadfinder/database';

const envCheck = validateProductionEnv(env);
if (!envCheck.valid) {
  console.error('❌ Production environment validation failed:');
  envCheck.errors.forEach((e) => console.error(`   - ${e}`));
  process.exit(1);
}

const app = createApp();

if (!process.env.VERCEL) {
  const server = app.listen(env.PORT, () => {
    console.log(`===============================================`);
    console.log(`🚀 LeadFinder API Server running on port ${env.PORT}`);
    console.log(`📡 Environment: ${env.NODE_ENV}`);
    console.log(`🔗 API Base: http://localhost:${env.PORT}${env.API_PREFIX}`);
    console.log(`❤️  Health Check: http://localhost:${env.PORT}${env.API_PREFIX}/health`);
    console.log(`===============================================`);
  });

  async function gracefulShutdown(signal: string) {
    console.log(`\nReceived ${signal}. Closing HTTP server and database connections...`);
    server.close(async () => {
      try {
        await prisma.$disconnect();
        console.log('Database disconnected cleanly. Exiting.');
        process.exit(0);
      } catch (err) {
        console.error('Error during Prisma disconnect:', err);
        process.exit(1);
      }
    });
  }

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
}

export default app;
