// Stand-in for the payment provider in tests: the same calls as Mollie, but opening the payment page means "paid".
import { createServer } from "node:http";

export async function fakePay(port = 0) {
  const payments = new Map();
  const base = () => `http://localhost:${server.address().port}`;
  const tell = (p) => fetch(p.webhookUrl, { method: "POST", body: new URLSearchParams({ id: p.id }) }).catch(() => {});
  const server = createServer(async (req, res) => {
    const json = (status, body) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
    const [, area, , id] = req.url.split("/");
    if (area === "v2") {
      if (req.headers.authorization !== "Bearer test_key") return json(401, { status: 401 });
      if (req.method === "POST") {
        let body = "";
        for await (const part of req) body += part;
        const p = { ...JSON.parse(body), id: `tr_${Math.random().toString(36).slice(2, 12)}`, status: "open" };
        p._links = { checkout: { href: `${base()}/checkout/pay/${p.id}` } };
        payments.set(p.id, p);
        return json(201, p);
      }
      return payments.has(id) ? json(200, payments.get(id)) : json(404, { status: 404 });
    }
    const p = payments.get(id);
    if (!p) return json(200, { ok: true });
    pay(p.id);
    await tell(p);
    await tell(p); // the real one can call more than once
    res.writeHead(302, { location: p.redirectUrl });
    res.end();
  });
  const pay = (id, change = {}) => Object.assign(payments.get(id), { status: "paid", paidAt: new Date().toISOString() }, change);
  await new Promise((ready) => server.listen(port, ready));
  return { url: base(), payments, pay, close: () => server.close() };
}

if (process.argv[1]?.endsWith("fake-pay.mjs")) await fakePay(Number(process.argv[2]));
