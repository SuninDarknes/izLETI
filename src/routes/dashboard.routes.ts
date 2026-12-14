import { Request, Response, Router } from "express";
import { DateRange, Grouping, statistics } from "../model/statistics.model";
import { requireOwner } from "../middleware/authorization";

const router: Router = Router();

function dashboardFilters(query: Request["query"]): {
    from: string; to: string; groupBy: Grouping; range: DateRange; error: string | null;
} {
    const from = typeof query.from === "string" ? query.from : "";
    const to = typeof query.to === "string" ? query.to : "";
    const groupBy = typeof query.groupBy === "string" ? query.groupBy : "month";

    const parseDate = (value: string): Date | null => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
        const date = new Date(`${value}T00:00:00`);
        if (Number.isNaN(date.getTime())) return null;
        const parts = value.split("-").map(Number);
        return date.getFullYear() === parts[0]
            && date.getMonth() + 1 === parts[1]
            && date.getDate() === parts[2] ? date : null;
    };

    const fromDate = from ? parseDate(from) : undefined;
    const toDate = to ? parseDate(to) : undefined;
    const validGroups: Grouping[] = ["day", "week", "month", "year"];

    let error: string | null = null;
    if ((from && !fromDate) || (to && !toDate)) {
        error = "Unesite ispravne datume.";
    } else if (fromDate && toDate && fromDate > toDate) {
        error = "Početni datum ne smije biti nakon završnog.";
    } else if (!validGroups.includes(groupBy as Grouping)) {
        error = "Odaberite ispravno grupiranje.";
    }

    return {
        from, to,
        groupBy: validGroups.includes(groupBy as Grouping) ? groupBy as Grouping : "month",
        range: { from: fromDate ?? undefined, to: toDate ?? undefined },
        error,
    };
}

router.get("/", requireOwner, async (req: Request, res: Response) => {
    const filters = dashboardFilters(req.query);
    if (filters.error) {
        res.status(400).render("dashboard", { ...filters, data: null, error: filters.error });
        return;
    }

    try {
        const data = await statistics.getStatistics(filters.range, 5, filters.groupBy);
        res.render("dashboard", { ...filters, data, error: null });
    } catch (error) {
        console.error("Could not load owner statistics:", error);
        res.status(503).render("dashboard", {
            ...filters, data: null,
            error: "Statistiku trenutačno nije moguće učitati. Pokušajte ponovno kasnije.",
        });
    }
});

router.get("/export", requireOwner, async (req: Request, res: Response) => {
    const filters = dashboardFilters(req.query);
    if (filters.error) {
        res.status(400).send(filters.error);
        return;
    }

    try {
        const csv = await statistics.exportReservations(filters.range, { dateBasis: "event" }, ";");
        res.setHeader("Content-Disposition", 'attachment; filename="izLETI-rezervacije.csv"');
        res.type("text/csv; charset=utf-8").send(csv);
    } catch (error) {
        console.error("Could not export owner statistics:", error);
        res.status(503).send("Izvoz rezervacija trenutačno nije dostupan.");
    }
});

export default router;