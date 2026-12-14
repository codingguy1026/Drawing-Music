// A static listen-only preview has no OAuth endpoints or configured identity provider.
const preview = process.env.NEXT_PUBLIC_MUSIC_PREVIEW === "true";
/** @type {import('next').NextConfig} */
const nextConfig = {
  output: preview ? "export" : "standalone",
  ...(preview ? {pageExtensions: ["tsx"]} : {}),
  devIndicators: false,
};
export default nextConfig;
