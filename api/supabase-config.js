function isServiceRoleKey(key) {
  if (key.startsWith("sb_secret_")) return true;

  const payload = key.split(".")[1];
  if (!payload) return false;

  try {
    const decoded = Buffer.from(payload, "base64url").toString("utf8");
    return JSON.parse(decoded).role === "service_role";
  } catch {
    return false;
  }
}

module.exports = function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");

  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Method not allowed." });
  }

  const url = process.env.SUPABASE_URL || "";
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY || "";
  if (!url || !publishableKey || isServiceRoleKey(publishableKey)) {
    return response.status(503).json({ error: "Supabase client configuration is unavailable." });
  }

  let projectUrl;
  try {
    projectUrl = new URL(url);
  } catch {
    return response.status(503).json({ error: "Supabase client configuration is invalid." });
  }

  if (projectUrl.protocol !== "https:"
    || (projectUrl.hostname !== "supabase.co" && !projectUrl.hostname.endsWith(".supabase.co"))) {
    return response.status(503).json({ error: "Supabase client configuration is invalid." });
  }

  return response.status(200).json({
    url,
    publishableKey,
    signInFunction: "sign-in-with-university-id"
  });
};
