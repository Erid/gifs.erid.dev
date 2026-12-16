// Type-only entry for clients (apps/web) that use Hono's typed `hc` client.
export type AppType = ReturnType<typeof import("./app").createApp>
