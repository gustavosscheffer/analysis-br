import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // /api/transfers reads this JSON at runtime; make sure it ships with the deploy
  outputFileTracingIncludes: {
    '/api/transfers': ['./src/data/transfers.json'],
  },
};

export default nextConfig;
