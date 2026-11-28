import { config } from "@/lib/config";
import { db } from "@/lib/db";
import { handle } from "@/lib/http";

export const dynamic = "force-dynamic";

export function GET() {
  return handle(async () => {
    await (await db()).query("SELECT 1");
    return Response.json({
      status: "ok",
      llmConfigured: Boolean(config.anthropicApiKey),
      model: config.anthropicModel,
      retentionHours: config.retentionHours,
      memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    });
  });
}
