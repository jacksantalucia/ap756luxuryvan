/** @type {import('next').NextConfig} */

// Note: no rewrites here on purpose. Next.js publishes rewrites in
// _buildManifest.js (loaded by every page), which would reveal the secret
// back-office path. The back office routing and its API proxy live in middleware.ts.
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
