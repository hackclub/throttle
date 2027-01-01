// Runs once when the server starts. The imports stay below the runtime check, so
// the edge build leaves them out.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // On long-running hosts (Coolify, Orchard, Docker) set MIGRATE_ON_START=true so
  // new tables are created on deploy.
  if (process.env.MIGRATE_ON_START === "true") {
    const url = process.env.MIGRATE_DATABASE_URL || process.env.DATABASE_URL;
    if (url) {
      const { runMigrations } = await import("./lib/db/migrate");
      try {
        await runMigrations(url);
        console.log("[db] migrations up to date");
      } catch (err) {
        // Fail the boot so the deploy shows as broken instead of half-working.
        console.error("[db] migrations failed", err);
        throw err;
      }
    } else {
      console.warn("[db] MIGRATE_ON_START is set but DATABASE_URL is empty; skipping migrations");
    }
  }

  // After the migrations, since it reads the help tables.
  const { helpConfig } = await import("./lib/help/config");
  if (helpConfig()) {
    const { startReminder } = await import("./lib/help/reminder");
    startReminder();
  }

  // Without Slack it still marks resolutions as kept.
  const { startStreakTimer } = await import("./lib/streak-slack");
  startStreakTimer();

  // In the background, so a lot of files can't hold up the start.
  const { copyUploadsToR2 } = await import("./lib/copy-uploads");
  void copyUploadsToR2();
}
