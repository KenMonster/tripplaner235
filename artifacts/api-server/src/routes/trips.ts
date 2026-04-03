import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, tripsTable, itineraryItemsTable, savedPlacesTable, transportModesTable } from "@workspace/db";
import { getTagsForPlaces } from "../lib/getTagsForPlaces";
import {
  CreateTripBody,
  UpdateTripBody,
  GetTripParams,
  GetTripResponse,
  UpdateTripParams,
  UpdateTripResponse,
  DeleteTripParams,
  ListTripsResponse,
} from "@workspace/api-zod";
import { differenceInDays, parseISO, addDays, format } from "date-fns";

const router: IRouter = Router();

router.get("/trips", async (_req, res): Promise<void> => {
  const trips = await db.select().from(tripsTable).orderBy(tripsTable.createdAt);
  res.json(ListTripsResponse.parse(trips));
});

router.post("/trips", async (req, res): Promise<void> => {
  const parsed = CreateTripBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { name, startDate, endDate, description } = parsed.data;
  const start = startDate instanceof Date ? startDate : parseISO(startDate as string);
  const end = endDate instanceof Date ? endDate : parseISO(endDate as string);
  const totalDays = Math.max(1, differenceInDays(end, start) + 1);
  const startDateStr = format(start, "yyyy-MM-dd");
  const endDateStr = format(end, "yyyy-MM-dd");

  const [trip] = await db.insert(tripsTable).values({
    name,
    startDate: startDateStr,
    endDate: endDateStr,
    description: description ?? null,
    totalDays,
  }).returning();
  res.status(201).json(GetTripResponse.parse({ ...trip, days: [] }));
});

router.get("/trips/:id", async (req, res): Promise<void> => {
  const params = GetTripParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [trip] = await db.select().from(tripsTable).where(eq(tripsTable.id, params.data.id));
  if (!trip) {
    res.status(404).json({ error: "Trip not found" });
    return;
  }

  const rawItems = await db
    .select({
      id: itineraryItemsTable.id,
      tripId: itineraryItemsTable.tripId,
      savedPlaceId: itineraryItemsTable.savedPlaceId,
      dayNumber: itineraryItemsTable.dayNumber,
      position: itineraryItemsTable.position,
      customName: itineraryItemsTable.customName,
      note: itineraryItemsTable.note,
      estimatedDuration: itineraryItemsTable.estimatedDuration,
      estimatedCost: itineraryItemsTable.estimatedCost,
      startMinutes: itineraryItemsTable.startMinutes,
      transportModeId: itineraryItemsTable.transportModeId,
      transportMode: {
        id: transportModesTable.id,
        name: transportModesTable.name,
        icon: transportModesTable.icon,
        color: transportModesTable.color,
      },
      place: savedPlacesTable,
    })
    .from(itineraryItemsTable)
    .leftJoin(savedPlacesTable, eq(itineraryItemsTable.savedPlaceId, savedPlacesTable.id))
    .leftJoin(transportModesTable, eq(itineraryItemsTable.transportModeId, transportModesTable.id))
    .where(eq(itineraryItemsTable.tripId, params.data.id))
    .orderBy(itineraryItemsTable.dayNumber, itineraryItemsTable.position);

  const placeIds = rawItems.map((i) => i.place?.id).filter((id): id is number => id != null);
  const tagsMap = await getTagsForPlaces(placeIds);
  const items = rawItems.map((item) => ({
    ...item,
    transportMode: item.transportMode?.id ? item.transportMode : null,
    place: item.place ? { ...item.place, tags: tagsMap.get(item.place.id) ?? [] } : null,
  }));

  const start = parseISO(trip.startDate);
  const days = Array.from({ length: trip.totalDays }, (_, i) => ({
    dayNumber: i + 1,
    date: format(addDays(start, i), "yyyy-MM-dd"),
    items: items.filter((item) => item.dayNumber === i + 1),
  }));

  res.json(GetTripResponse.parse({ ...trip, days }));
});

router.put("/trips/:id", async (req, res): Promise<void> => {
  const params = UpdateTripParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateTripBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.startDate && parsed.data.endDate) {
    const start = parsed.data.startDate instanceof Date ? parsed.data.startDate : parseISO(parsed.data.startDate as string);
    const end = parsed.data.endDate instanceof Date ? parsed.data.endDate : parseISO(parsed.data.endDate as string);
    updateData.totalDays = Math.max(1, differenceInDays(end, start) + 1);
    updateData.startDate = format(start, "yyyy-MM-dd");
    updateData.endDate = format(end, "yyyy-MM-dd");
  }

  const [trip] = await db.update(tripsTable).set(updateData).where(eq(tripsTable.id, params.data.id)).returning();
  if (!trip) {
    res.status(404).json({ error: "Trip not found" });
    return;
  }
  res.json(UpdateTripResponse.parse(trip));
});

router.delete("/trips/:id", async (req, res): Promise<void> => {
  const params = DeleteTripParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db.delete(tripsTable).where(eq(tripsTable.id, params.data.id)).returning();
  if (!deleted) {
    res.status(404).json({ error: "Trip not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
