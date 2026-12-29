import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import { ZodError } from "zod";
import { auth } from "./routes/auth";
import { transactions } from "./routes/transactions";
import { categories } from "./routes/categories";
import { dashboard } from "./routes/dashboard";
import { settings } from "./routes/settings";
import { features } from "./routes/features";
import { requireAuth } from "./lib/auth";

export const app = express();
app.use(cors({ origin: true }));
app.use(express.json({ limit: "100kb" }));
app.get("/api/health", (_q, r) => r.json({ ok: true }));
app.use("/api/auth", auth);
app.use("/api/transactions", requireAuth, transactions);
app.use("/api/categories", requireAuth, categories);
app.use("/api/dashboard", requireAuth, dashboard);
app.use("/api/settings", requireAuth, settings);
app.use("/api", requireAuth, features);

// async errors: Express 5 forwards rejected promises here
app.use((e: unknown, _q: Request, res: Response, _n: NextFunction) => {
  if (e instanceof ZodError) return res.status(400).json({ error: e.issues[0].message, fields: e.issues.map((i) => ({ field: i.path.join("."), message: i.message })) });
  if (e instanceof SyntaxError) return res.status(400).json({ error: "Invalid request body." });
  console.error(e);
  res.status(500).json({ error: "Something went wrong on our side. Please try again." });
});

if (process.argv[1]?.endsWith("index.ts")) {
  const port = Number(process.env.PORT ?? 4000);
  app.listen(port, () => console.log(`PennyWise API on http://localhost:${port}`));
}
