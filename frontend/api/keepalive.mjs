// Runs once a day from the cron entry in vercel.json, so the free database is
// used regularly and is not paused for being idle.
export async function GET() {
  const api = (process.env.VITE_API_URL || '').replace(/\/+$/, '')
  if (!api) return Response.json({ error: 'VITE_API_URL is not set' }, { status: 500 })

  try {
    const res = await fetch(`${api}/health/db`, { signal: AbortSignal.timeout(55000) })
    return Response.json({ backend: res.status }, { status: res.ok ? 200 : 502 })
  } catch (error) {
    return Response.json({ error: error.name }, { status: 504 })
  }
}
