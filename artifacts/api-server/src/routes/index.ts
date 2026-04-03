import { Router, type IRouter } from "express";
import healthRouter from "./health";
import savedPlacesRouter from "./saved-places";
import tripsRouter from "./trips";
import itineraryRouter from "./itinerary";
import budgetRouter from "./budget";
import tagsRouter from "./tags";
import sharesRouter from "./shares";
import resolveMapsLinkRouter from "./resolve-maps-link";
import transportModesRouter from "./transport-modes";

const router: IRouter = Router();

router.use(healthRouter);
router.use(tagsRouter);
router.use(transportModesRouter);
router.use(savedPlacesRouter);
router.use(tripsRouter);
router.use(itineraryRouter);
router.use(budgetRouter);
router.use(sharesRouter);
router.use(resolveMapsLinkRouter);

export default router;
