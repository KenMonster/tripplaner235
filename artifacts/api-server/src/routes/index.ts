import { Router, type IRouter } from "express";
import healthRouter from "./health";
import savedPlacesRouter from "./saved-places";
import tripsRouter from "./trips";
import itineraryRouter from "./itinerary";
import budgetRouter from "./budget";
import tagsRouter from "./tags";
import sharesRouter from "./shares";
import resolveMapsLinkRouter from "./resolve-maps-link";

const router: IRouter = Router();

router.use(healthRouter);
router.use(tagsRouter);
router.use(savedPlacesRouter);
router.use(tripsRouter);
router.use(itineraryRouter);
router.use(budgetRouter);
router.use(sharesRouter);
router.use(resolveMapsLinkRouter);

export default router;
