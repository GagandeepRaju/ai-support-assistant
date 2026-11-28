import { config } from "@/lib/config";
import { deleteArticle, updateArticle } from "@/lib/db";
import { HttpError, handle, sessionOf, textField, uuidOf } from "@/lib/http";

const NOT_EDITABLE = "Article not found, or it is a built-in article that cannot be changed.";

export function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const session = sessionOf(request);
    const id = uuidOf((await params).id);
    const body = await request.json().catch(() => null);
    const article = await updateArticle(
      session,
      id,
      textField(body, "title", 120),
      textField(body, "body", config.maxArticleChars),
    );
    if (!article) throw new HttpError(404, NOT_EDITABLE);
    return Response.json(article);
  });
}

export function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    if (!(await deleteArticle(sessionOf(request), uuidOf((await params).id)))) {
      throw new HttpError(404, NOT_EDITABLE);
    }
    return new Response(null, { status: 204 });
  });
}
