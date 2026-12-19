import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Allowed frontend origins, comma separated (e.g. the Vercel URL in
  // production). When not set, any localhost port is allowed, because Vite
  // moves to 5174, 5175... when 5173 is already taken.
  const configured = (process.env.CORS_ORIGIN ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const origins =
    configured.length > 0
      ? configured
      : [/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

  app.enableCors({
    origin: origins,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  // Global request validation
  app.useGlobalPipes(
    new ValidationPipe({
      // Unknown fields are stripped before they reach a service.
      whitelist: true,
      transform: true,
    }),
  );

  // Render, Railway and similar hosts send SIGTERM before restarting.
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  Logger.log(`API listening on port ${port}`, 'Bootstrap');
}

bootstrap().catch((error: unknown) => {
  Logger.error(error, 'Bootstrap');
  process.exit(1);
});
