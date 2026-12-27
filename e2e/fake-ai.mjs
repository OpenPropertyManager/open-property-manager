// Stand-in for the AI provider in tests. It answers a few fixed sentences and fails on purpose for others.
import { createServer } from "node:http";

const blank = { suggestions: [], invoice_id: null, question: null, repair: null, dispute: null, worse: false, danger: "none" };
const repair = (ready) => ({
  ...blank, action: "repair",
  reply: ready ? "Model: I have enough. Check the request and send it." : "Model: How bad is it?",
  suggestions: ready ? [] : ["Just a little", "Very bad"],
  repair: { title: "Dripping shower", description: "The shower head keeps dripping", trade: "plumbing", room_id: "bathroom", urgency: "routine", why: "It only drips", gas_appliance: false, ready },
});

export function answer(text) {
  if (/odd smell/.test(text)) return { ...blank, action: "answer", reply: "Model: careful", danger: "gas" };
  if (/dog/.test(text)) return { ...blank, action: "pass_to_manager", reply: "Model: shall I pass it on?", question: "Can I keep a dog?" };
  if (/shower/.test(text)) return repair(false);
  if (/little/.test(text)) return repair(true);
  if (/invoice/.test(text)) return { ...blank, action: "explain_invoice", reply: "Model: here is your invoice.", invoice_id: "F-2001" };
  return { ...blank, action: "answer", reply: "Model: hello" };
}

export const server = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (req.method !== "POST") return res.end("ok");
    const last = JSON.parse(body).messages.at(-1).content.at(-1).text;
    if (/overloaded/.test(last)) return res.writeHead(529, { "content-type": "application/json" }).end(JSON.stringify({ type: "error", error: { type: "overloaded_error", message: "busy" } }));
    const text = /nonsense/.test(last) ? "{not json" : JSON.stringify(answer(last));
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ id: "msg_1", type: "message", role: "assistant", model: "stand-in", content: [{ type: "text", text }], stop_reason: /declined/.test(last) ? "refusal" : "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }));
  });
});

if (process.argv[2]) server.listen(Number(process.argv[2]));
