import type { NextConfig } from 'next';
import { resolve } from 'node:path';

const workspaceRoot = resolve(process.cwd(), '../..');

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: workspaceRoot,
};

export default nextConfig;
