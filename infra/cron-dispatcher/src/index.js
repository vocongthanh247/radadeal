/**
 * Central 0-VND Cron Dispatcher (Cloudflare Workers Free Plan).
 *
 * Replaces unreliable GitHub Actions `on.schedule` (which frequently delays 1-4h or drops runs)
 * by calling GitHub's `workflow_dispatch` REST API on exact UTC cron schedules.
 *
 * Required secret:
 *   GH_DISPATCH_TOKEN — GitHub token with `repo` / `workflow` (or `actions:write`) scope.
 */

const OWNER = "vocongthanh247";

/** @type {Record<string, Array<{repo: string, workflow: string, inputs?: Record<string, string>}>>} */
const SCHEDULE_MAP = {
  // 10:15 ICT (03:15 UTC)
  "15 3 * * *": [
    { repo: "radadeal", workflow: "deploy.yml" },
    { repo: "radadeal", workflow: "social-post.yml", inputs: { mode: "product", dry_run: "false" } },
  ],
  // 13:10 ICT (06:10 UTC)
  "10 6 * * *": [
    {
      repo: "badgeroff",
      workflow: "auto-generate-posts.yml",
      inputs: { count: "4", mode: "studio", model: "auto", status: "ready", force: "false" },
    },
  ],
  // 15:15 ICT (08:15 UTC)
  "15 8 * * *": [
    { repo: "radadeal", workflow: "deploy.yml" },
    { repo: "radadeal", workflow: "social-post.yml", inputs: { mode: "digest", dry_run: "false" } },
  ],
  // 20:05 ICT (13:05 UTC)
  "5 13 * * *": [
    { repo: "radadeal", workflow: "deploy.yml" },
    { repo: "radadeal", workflow: "social-post.yml", inputs: { mode: "product", dry_run: "false" } },
  ],
  // 21:17 ICT (14:17 UTC)
  "17 14 * * *": [
    { repo: "badgeroff", workflow: "publish-posts.yml", inputs: { dry_run: "false", force: "false" } },
    { repo: "radadeal", workflow: "daily-report.yml" },
  ],
};

async function dispatchWorkflow(token, job) {
  const url = `https://api.github.com/repos/${OWNER}/${job.repo}/actions/workflows/${job.workflow}/dispatches`;
  const payload = job.inputs ? { ref: "main", inputs: job.inputs } : { ref: "main" };

  const resp = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "radadeal-badgeroff-cron-worker/1.0",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    console.error(`[FAIL] ${job.repo}/${job.workflow} -> HTTP ${resp.status}: ${errText.slice(0, 200)}`);
    return { ...job, ok: false, status: resp.status };
  }
  console.log(`[OK] Dispatched ${job.repo}/${job.workflow} (${JSON.stringify(job.inputs || {})})`);
  return { ...job, ok: true, status: resp.status };
}

export default {
  async scheduled(controller, env, ctx) {
    const token = (env.GH_DISPATCH_TOKEN || "").trim();
    if (!token) {
      console.error("Missing GH_DISPATCH_TOKEN secret in Cloudflare Worker.");
      return;
    }

    const jobs = SCHEDULE_MAP[controller.cron] || [];
    if (!jobs.length) {
      console.warn(`No jobs mapped for cron '${controller.cron}'.`);
      return;
    }

    ctx.waitUntil(
      Promise.all(jobs.map((job) => dispatchWorkflow(token, job))).then((results) => {
        console.log(`Cron '${controller.cron}' finished:`, JSON.stringify(results));
      })
    );
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return Response.json({
        ok: true,
        worker: "radadeal-badgeroff-cron",
        token_configured: Boolean((env.GH_DISPATCH_TOKEN || "").trim()),
        schedules_utc: Object.keys(SCHEDULE_MAP),
      });
    }
    return new Response("Rada Deal & Badgeroff Cron Dispatcher OK", { status: 200 });
  },
};
