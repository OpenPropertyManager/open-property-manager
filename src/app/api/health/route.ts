import { isLive, pool } from "@/server/db/pool";
import { answer } from "@/server/http";

export const dynamic = "force-dynamic";

/** For the container and for a monitor: the app answers and can reach its database. */
export const GET = () =>
  answer(async () => {
    if (isLive()) await pool().query("select 1");
    return { ok: true };
  });
