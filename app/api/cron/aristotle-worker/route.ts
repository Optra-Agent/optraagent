import { NextResponse } from "next/server";
import { AristotleVerificationWorker } from "../../../../lib/aristotle/worker";

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get("authorization") ?? "";
  if (secret && authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const worker = new AristotleVerificationWorker();
  const steps = [];
  for (let i = 0; i < 5; i += 1) {
    const res = await worker.processNextJob(`cron-${process.pid}`);
    if (!res.processed) break;
    steps.push(res);
  }

  return NextResponse.json({
    ok: true,
    processedCount: steps.length,
    steps,
  });
}
