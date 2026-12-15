import { handler } from "../netlify/functions/dialogue.mjs";

export default async function (req, res) {
  const result = await handler({
    httpMethod: req.method,
    headers: req.headers,
    body: typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {}),
  });
  res.status(result.statusCode).setHeader("Content-Type", "application/json").setHeader("Cache-Control", "no-store").send(result.body);
}
