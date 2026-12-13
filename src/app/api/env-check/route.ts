export async function GET() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Response.json({
    hasServiceKey: Boolean(key),
    length: key?.length ?? 0,
    supabaseNamesSeen: Object.keys(process.env).filter((name) =>
      name.includes("SUPABASE"),
    ),
  });
}