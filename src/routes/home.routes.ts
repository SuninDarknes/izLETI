import { Request, Response, Router } from "express";
import { GOOGLE_CLIENT_ID } from "../google-auth.config";
import { requireAdmin, requireLogin, requireOwner } from "../middleware/authorization";
import { Role, User, users } from "../model/users.model";
import { DateRange, Grouping, statistics } from "../model/statistics.model";

const router: Router = Router();

router.get("/", (req: Request, res: Response) => {
    res.render("home");
});


export default router;