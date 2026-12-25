import { createServer } from "node:net";

/**
 * A mail server that accepts everything and keeps it. For tests only.
 * @param {{ refuse?: () => boolean }} options
 * @returns {Promise<{ url: string, mails: { to: string[], data: string }[], close: () => void }>}
 */
export function fakeSmtp({ refuse = () => false } = {}) {
  const mails = [];
  const server = createServer((socket) => {
    let buffer = "", mail = { to: [], data: "" }, inData = false;
    const say = (s) => socket.write(`${s}\r\n`);
    socket.on("error", () => {});
    say("220 test");
    socket.on("data", (chunk) => {
      buffer += chunk;
      for (let end; (end = buffer.indexOf("\r\n")) >= 0; ) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (inData) {
          if (line === ".") { inData = false; mails.push(mail); mail = { to: [], data: "" }; say("250 ok"); } else mail.data += `${line}\n`;
        } else if (/^(EHLO|HELO)/i.test(line)) say("250 test");
        else if (/^RCPT TO/i.test(line)) { if (refuse()) say("451 try later"); else { mail.to.push(line.match(/<(.+)>/)[1]); say("250 ok"); } }
        else if (/^DATA/i.test(line)) { inData = true; say("354 go"); }
        else if (/^QUIT/i.test(line)) { say("221 bye"); socket.end(); } else say("250 ok");
      }
    });
  });
  return new Promise((done) => server.listen(0, "127.0.0.1", () => done({ url: `smtp://127.0.0.1:${server.address().port}`, mails, close: () => server.close() })));
}
