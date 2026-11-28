import { config } from "@/lib/config";
import { countOwnArticles, createArticle, listArticles } from "@/lib/db";
import { HttpError, handle, sessionOf, textField } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Built-in help articles plus the ones this visitor wrote. */
export function GET(request: Request) {
  return handle(async () => Response.json(await listArticles(sessionOf(request))));
}

export function POST(request: Request) {
  return handle(async () => {
    const session = sessionOf(request);
    const body = await request.json().catch(() => null);
    const title = textField(body, "title", 120);
    const text = textField(body, "body", config.maxArticleChars);
    if ((await countOwnArticles(session)) >= config.maxOwnArticles) {
      throw new HttpError(409, `You can add up to ${config.maxOwnArticles} articles in this demo.`);
    }
    return Response.json(await createArticle(session, title, text), { status: 201 });
  });
}
