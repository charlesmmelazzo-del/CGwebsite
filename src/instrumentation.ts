/**
 * Runs once when the server starts. On the Node server it starts the one-minute
 * timer that sends website notifications an admin SCHEDULED (see
 * src/instrumentation-node.ts). The check on NEXT_RUNTIME must wrap the import
 * so the edge build drops it (web-push needs Node).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}
