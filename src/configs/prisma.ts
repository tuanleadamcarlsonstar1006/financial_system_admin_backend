import { Prisma, PrismaClient } from '@prisma/client';
import { createPrismaRedisCache } from 'prisma-redis-middleware';

const prisma = new PrismaClient();

const cacheMiddleware: Prisma.Middleware = createPrismaRedisCache({
  storage: {
    type: 'memory',
    options: { invalidation: true /*,log: console*/ },
  },
  cacheTime: 100,
});

prisma.$use(cacheMiddleware);

export { prisma };