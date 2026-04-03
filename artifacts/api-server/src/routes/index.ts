import { Router, type IRouter } from "express";
import healthRouter from "./health";
import savedPlacesRouter from "./saved-places";
import tripsRouter from "./trips";
import itineraryRouter from "./itinerary";
import budgetRouter from "./budget";
import tagsRouter from "./tags";

const router: IRouter = Router();

router.use(healthRouter);
router.use(tagsRouter);
router.use(savedPlacesRouter);
router.use(tripsRouter);
router.use(itineraryRouter);
router.use(budgetRouter);

export default router;
