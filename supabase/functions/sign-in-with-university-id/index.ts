import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const maxRequestBodyBytes = 8192;
const allowedOrigins = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

class RequestBodyTooLargeError extends Error {}

async function readJsonBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError("Invalid request.");

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxRequestBodyBytes) {
        await reader.cancel();
        throw new RequestBodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

function jsonResponse(body: unknown, status: number, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Vary": "Origin"
    }
  });
}

Deno.serve(async (request) => {
  const requestOrigin = request.headers.get("Origin") ?? "";
  const allowedOrigin = allowedOrigins.includes(requestOrigin) ? requestOrigin : "";

  if (!allowedOrigin) {
    return new Response("Origin not allowed", { status: 403 });
  }

  if (request.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": allowedOrigin,
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Vary": "Origin"
      }
    });
  }

  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405, allowedOrigin);
  }

  const contentType = request.headers.get("Content-Type") ?? "";
  if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
    return jsonResponse({ error: "Invalid request." }, 400, allowedOrigin);
  }

  const contentLength = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(contentLength) && contentLength > maxRequestBodyBytes) {
    return jsonResponse({ error: "Request is too large." }, 413, allowedOrigin);
  }

  let body: unknown;
  try {
    body = await readJsonBody(request);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return jsonResponse({ error: "Request is too large." }, 413, allowedOrigin);
    }
    return jsonResponse({ error: "Invalid request." }, 400, allowedOrigin);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse({ error: "Invalid request." }, 400, allowedOrigin);
  }

  const payload = body as Record<string, unknown>;
  const universityId = typeof payload.universityId === "string"
    ? payload.universityId.trim().toUpperCase()
    : "";
  const password = typeof payload.password === "string" ? payload.password : "";

  if (!universityId || universityId.length > 64 || !password || password.length > 1024) {
    return jsonResponse({ error: "Enter a valid university ID and password." }, 400, allowedOrigin);
  }

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse({ error: "Sign-in is not configured. Contact the portal administrator." }, 503, allowedOrigin);
  }

  try {
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
    const publicClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: profile, error: profileError } = await adminClient
      .from("bsu_portal_profiles")
      .select("id")
      .eq("university_id", universityId)
      .eq("status", "active")
      .maybeSingle();

    if (profileError) {
      console.error("University ID profile lookup failed.", profileError.code);
      return jsonResponse({ error: "Sign-in could not be completed. Please try again later." }, 500, allowedOrigin);
    }

    if (!profile) {
      return jsonResponse({ error: "University ID or password is incorrect, or the account is not active." }, 401, allowedOrigin);
    }

    const { data: account, error: accountError } = await adminClient.auth.admin.getUserById(profile.id);
    if (accountError) {
      console.error("University ID account lookup failed.", accountError.code);
      return jsonResponse({ error: "Sign-in could not be completed. Please try again later." }, 500, allowedOrigin);
    }

    const email = account.user?.email ?? "";
    if (!email) {
      return jsonResponse({ error: "University ID or password is incorrect, or the account is not active." }, 401, allowedOrigin);
    }

    const { data: authData, error: authError } = await publicClient.auth.signInWithPassword({
      email,
      password
    });

    if (authError?.status === 429) {
      return jsonResponse({ error: "Too many sign-in attempts. Wait before trying again." }, 429, allowedOrigin);
    }

    if (authError && [400, 401].includes(authError.status ?? 0)) {
      return jsonResponse({ error: "University ID or password is incorrect, or the account is not active." }, 401, allowedOrigin);
    }

    if (authError || !authData.session) {
      console.error("Supabase Auth sign-in failed.", authError?.status ?? "No session returned");
      return jsonResponse({ error: "Sign-in could not be completed. Please try again later." }, 500, allowedOrigin);
    }

    return jsonResponse({
      session: {
        access_token: authData.session.access_token,
        refresh_token: authData.session.refresh_token
      }
    }, 200, allowedOrigin);
  } catch (error) {
    console.error("University ID sign-in failed.", error instanceof Error ? error.name : "Unknown error");
    return jsonResponse({ error: "Sign-in could not be completed. Please try again later." }, 500, allowedOrigin);
  }
});
