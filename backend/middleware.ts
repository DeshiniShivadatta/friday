import type { Request, Response, NextFunction } from "express";
import { createSupabaseClient } from "./client";

const client = createSupabaseClient();

export async function middleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      (req as any).isGuest = true;
      (req as any).userId = null;
      return next();
    }

    const token = authHeader.replace("Bearer ", "");
    const { data, error } = await client.auth.getUser(token);

    if (error || !data.user) {
      return res.status(403).json({ message: "Invalid token" });
    }

    (req as any).userId = data.user.id;
    (req as any).isGuest = false;
    next();
  } catch (error) {
    return res.status(500).json({ message: "Internal server error" });
  }
}