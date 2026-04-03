import { Router, type IRouter } from "express";
import { eq, inArray } from "drizzle-orm";
import { db, tagsTable, placeTagsTable } from "@workspace/db";
import {
  ListTagsResponse,
  CreateTagBody,
  CreateTagResponse,
  UpdateTagParams,
  UpdateTagBody,
  UpdateTagResponse,
  DeleteTagParams,
  SetPlaceTagsParams,
  SetPlaceTagsBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/tags", async (_req, res): Promise<void> => {
  const tags = await db.select().from(tagsTable).orderBy(tagsTable.createdAt);
  res.json(ListTagsResponse.parse(tags));
});

router.post("/tags", async (req, res): Promise<void> => {
  const parsed = CreateTagBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [tag] = await db.insert(tagsTable).values(parsed.data).returning();
  res.status(201).json(CreateTagResponse.parse(tag));
});

router.put("/tags/:id", async (req, res): Promise<void> => {
  const params = UpdateTagParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateTagBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [tag] = await db
    .update(tagsTable)
    .set(parsed.data)
    .where(eq(tagsTable.id, params.data.id))
    .returning();
  if (!tag) {
    res.status(404).json({ error: "Tag not found" });
    return;
  }
  res.json(UpdateTagResponse.parse(tag));
});

router.delete("/tags/:id", async (req, res): Promise<void> => {
  const params = DeleteTagParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db
    .delete(tagsTable)
    .where(eq(tagsTable.id, params.data.id))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Tag not found" });
    return;
  }
  res.sendStatus(204);
});

router.put("/saved-places/:id/tags", async (req, res): Promise<void> => {
  const params = SetPlaceTagsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = SetPlaceTagsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const placeId = params.data.id;
  await db.delete(placeTagsTable).where(eq(placeTagsTable.placeId, placeId));

  if (parsed.data.tagIds.length > 0) {
    await db.insert(placeTagsTable).values(
      parsed.data.tagIds.map((tagId) => ({ placeId, tagId })),
    );
  }

  res.sendStatus(204);
});

export default router;
