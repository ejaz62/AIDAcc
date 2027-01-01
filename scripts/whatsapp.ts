/**
 * Sets up and checks automatic WhatsApp delivery against Meta, using the keys in .env.local.
 *
 *   npm run whatsapp -- status     Is everything filled in, does Meta accept it, is the template approved? (reads only)
 *   npm run whatsapp -- template   Sends the message template to Meta for approval
 *   npm run whatsapp -- hello      Sends Meta's own "Hello World" test message to AIDA's WhatsApp
 *   npm run whatsapp -- receipts   Passes delivery receipts, and nothing else, on to the local website (port 3999)
 *
 * Keys are never printed.
 */
import http from "node:http";
import { config } from "dotenv";
import { DEFAULT_TEMPLATE, GRAPH_VERSION, templateDefinition, whatsappConfig } from "../src/features/questionnaire/whatsapp";

config({ path: [".env.local"], quiet: true });
const env = process.env;
const token = env.WHATSAPP_ACCESS_TOKEN?.trim() ?? "";
const account = env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() ?? "";
const settings = whatsappConfig();
const template = env.WHATSAPP_TEMPLATE_NAME || DEFAULT_TEMPLATE;

type GraphReply = { error?: { code?: number; message?: string } } & Record<string, unknown>;
async function graph(path: string, body?: object): Promise<GraphReply> {
  const response = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${path}`, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await response.json().catch(() => ({}))) as GraphReply;
  if (!response.ok) throw new Error(`Meta says (${data.error?.code ?? response.status}): ${(data.error?.message ?? "no reason given").replaceAll(token, "[key]")}`);
  return data;
}
const need = (ok: unknown, names: string) => {
  if (!ok) throw new Error(`Please fill in ${names} in .env.local first.`);
};

async function status() {
  for (const name of ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_BUSINESS_ACCOUNT_ID", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"]) console.log(`${env[name]?.trim() ? "filled in " : "MISSING   "} ${name}`);
  if (!settings) return;
  console.log(`Questionnaires go to +${settings.to}`);
  const number = await graph(`${settings.phoneNumberId}?fields=display_phone_number,verified_name`);
  console.log(`Meta accepts the key. Sending number: ${number.display_phone_number} (${number.verified_name})`);
  if (!account) return;
  const { data } = (await graph(`${account}/message_templates?name=${template}&fields=name,status,language,rejected_reason`)) as { data?: Array<Record<string, string>> };
  const mine = (data ?? []).filter((t) => t.name === template);
  console.log(mine.length ? mine.map((t) => `Template ${t.name} (${t.language}): ${t.status}${t.status === "REJECTED" ? `, ${t.rejected_reason}` : ""}`).join("\n") : `Template ${template}: not sent to Meta yet`);
}

async function submitTemplate() {
  need(token && account, "WHATSAPP_ACCESS_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID");
  const result = await graph(`${account}/message_templates`, templateDefinition(template, env.WHATSAPP_TEMPLATE_LANGUAGE || "en"));
  console.log(`Template sent to Meta. Status: ${result.status}`);
}

async function hello() {
  need(settings, "WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID");
  await graph(`${settings!.phoneNumberId}/messages`, { messaging_product: "whatsapp", to: settings!.to, type: "template", template: { name: "hello_world", language: { code: "en_US" } } });
  console.log(`WhatsApp accepted the test message for +${settings!.to}. Accepted is not delivered: please look at that phone.`);
}

/** A tunnel for Meta may point here instead of at the website, so that nothing else on this computer can be reached. */
function receipts() {
  const path = "/api/whatsapp/webhook";
  http
    .createServer((req, res) => {
      if (new URL(req.url ?? "/", "http://local").pathname !== path || !["GET", "POST"].includes(req.method ?? "")) return void res.writeHead(404).end();
      const onward = http.request({ host: "127.0.0.1", port: 3000, path: req.url, method: req.method, headers: { ...req.headers, host: "localhost:3000" } }, (r) => {
        res.writeHead(r.statusCode ?? 502, r.headers);
        r.pipe(res);
      });
      onward.on("error", () => res.writeHead(502).end());
      req.pipe(onward);
    })
    .listen(3999, "127.0.0.1", () => console.log(`Only http://localhost:3999${path} is passed on to the local website.`));
}

const commands: Record<string, () => void | Promise<void>> = { status, template: submitTemplate, hello, receipts };
const command = commands[process.argv[2] ?? "status"];
if (!command) {
  console.error(`Use one of: ${Object.keys(commands).join(", ")}`);
  process.exitCode = 1;
} else
  Promise.resolve()
    .then(command)
    .catch((err: unknown) => {
      console.error(err instanceof Error ? err.message : err);
      process.exitCode = 1;
    });
