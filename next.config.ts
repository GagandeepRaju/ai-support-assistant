import type { NextConfig } from "next";

// BASE_PATH lets the app run under a path prefix such as /support behind a
// reverse proxy. It is fixed at build time; leave it unset to serve at "/".
const basePath = process.env.BASE_PATH ?? "";

const config: NextConfig = {
  output: "standalone",
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  // pg is a server-only dependency that should not be bundled.
  serverExternalPackages: ["pg"],
};

export default config;
