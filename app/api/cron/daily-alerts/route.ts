import { NextResponse, type NextRequest } from "next/server";
import { runDailyAlerts } from "@/lib/alerts";

// Called once a day by the Netlify scheduled function in netlify/functions.
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorised", { status: 401 });
  }
  const result = await runDailyAlerts();
  return NextResponse.json(result);
}
