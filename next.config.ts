import type {NextConfig} from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Spotify's OAuth callback must use 127.0.0.1 (it rejects http://localhost),
  // so the app runs at 127.0.0.1:3000 in dev. Allow HMR from that origin.
  allowedDevOrigins: ['127.0.0.1'],
}

export default nextConfig
