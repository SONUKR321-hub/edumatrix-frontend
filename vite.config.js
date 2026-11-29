import { defineConfig, loadEnv } from "vite";
const middleware = async (server) => {
  const { api } = await import("./server/api.mjs");
  server.middlewares.use((req, res, next) =>
    req.url.startsWith("/api/") ? api(req, res) : next(),
  );
};
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  for (const k of [
    "DATABASE_URL",
    "VITE_SUPABASE_URL",
    "VITE_SUPABASE_PUBLISHABLE_KEY",
    "COOKIE_SECURE",
    "EDU_DB",
  ])
    if (env[k] && !process.env[k]) process.env[k] = env[k];
  return {
    server: {
      fs: {
        deny: [
          ".env",
          ".env.*",
          "*.pem",
          "*.crt",
          "**/.git/**",
          "**/.data/**",
          "**/server/**",
        ],
      },
    },
    plugins: [
      {
        name: "institute-register",
        configureServer: middleware,
        configurePreviewServer: middleware,
      },
    ],
  };
});
