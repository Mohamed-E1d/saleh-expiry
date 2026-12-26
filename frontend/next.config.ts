import type { NextConfig } from 'next';

// الفرونت بيمرر /api/* للباك عشان الطلبات تبقى same-origin
// في الإنتاج BACKEND_URL = رابط الباك على Vercel
const backendUrl = process.env.BACKEND_URL || 'http://localhost:4000';

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${backendUrl}/api/:path*` }];
  },
};

export default nextConfig;
