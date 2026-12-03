// Runs every day at 6 am Perth time (22:00 UTC) and asks the app to send
// the day's alert emails.
import type { Config } from "@netlify/functions";

export default async () => {
  const res = await fetch(`${process.env.URL}/api/cron/daily-alerts`, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
  });
  console.log("daily alerts", res.status, await res.text());
};

export const config: Config = { schedule: "0 22 * * *" };
