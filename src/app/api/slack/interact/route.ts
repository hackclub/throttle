import { after } from "next/server";
import { buttonPressSchema, handleButton } from "@/lib/help/buttons";
import { helpConfig, logHelpError } from "@/lib/help/config";
import { readSlackRequest } from "@/lib/help/verify";

/** Button presses on the help bot's messages. */
export async function POST(request: Request): Promise<Response> {
  const body = await readSlackRequest(request);
  if (body instanceof Response) return body;
  if (!helpConfig()) return new Response("The help bot is off", { status: 503 });

  let json: unknown;
  try {
    json = JSON.parse(new URLSearchParams(body).get("payload") ?? "");
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const press = buttonPressSchema.safeParse(json);
  if (press.success) {
    after(() => handleButton(press.data).catch((err) => logHelpError("button", err)));
  }
  return new Response(null, { status: 200 });
}
