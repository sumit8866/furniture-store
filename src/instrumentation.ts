/** Starts the shop's cleaning job when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") (await import("./server/housekeeping")).startHousekeeping();
}
