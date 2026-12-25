/** @type {import('next').NextConfig} */

// Note: no rewrites here on purpose. Next.js publishes rewrites in
// _buildManifest.js (loaded by every page), which would reveal the secret
// back-office path. The back office routing and its API proxy live in middleware.ts.
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  // Browser protections for every page. The back office gets stricter values of its own in middleware.ts.
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        // Another site cannot show our pages in a frame and trick visitors into clicking them.
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        // A booking link holds its key: other sites only ever see our domain name.
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
      ],
    },
  ],
};

export default nextConfig;
