import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
const SECRET = process.env.JWT_SECRET ?? "dev-secret";
export const signToken = (userId: string) => jwt.sign({ sub: userId }, SECRET, { expiresIn: "7d" });
export interface AuthReq extends Request { userId: string }
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) return res.status(401).json({ error: "Please log in to continue." });
  try {
    const p = jwt.verify(h.slice(7), SECRET) as { sub: string };
    (req as AuthReq).userId = p.sub;
    next();
  } catch {
    res.status(401).json({ error: "Your session has expired. Please log in again." });
  }
}
