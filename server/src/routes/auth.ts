import { Router } from "express";
import bcrypt from "bcrypt";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import { UserModel, toPublicUser } from "../models/User.js";
import { HttpError } from "../middleware/errors.js";
import { clearAuthCookie, requireAuth, setAuthCookie } from "../middleware/auth.js";
import { authLimiter } from "../middleware/rateLimit.js";

const BCRYPT_ROUNDS = 10;
// Native bcrypt hashes on libuv's thread pool, so logins don't block other requests.
// DUMMY_HASH is compared against when the email doesn't exist, so login timing doesn't reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", BCRYPT_ROUNDS);

const email = z.email({ error: "Please enter a valid email address" }).trim().toLowerCase();

const signupSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80, "Name is too long"),
  email,
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(72, "Password must be at most 72 characters"),
});

const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required"),
});

export function authRouter(config: AppConfig) {
  const router = Router();
  const limiter = authLimiter(config.rateLimits.auth, config.clientIpHeader);

  router.post("/signup", limiter, async (req, res) => {
    const input = signupSchema.parse(req.body);
    if (await UserModel.exists({ email: input.email })) {
      throw new HttpError(409, "An account with this email already exists");
    }
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    let user;
    try {
      user = await UserModel.create({ name: input.name, email: input.email, passwordHash });
    } catch (err) {
      // Race with a concurrent signup for the same email.
      if ((err as { code?: number }).code === 11000) {
        throw new HttpError(409, "An account with this email already exists");
      }
      throw err;
    }
    setAuthCookie(res, user.id, config);
    res.status(201).json({ user: toPublicUser(user) });
  });

  router.post("/login", limiter, async (req, res) => {
    const input = loginSchema.parse(req.body);
    const user = await UserModel.findOne({ email: input.email });
    const valid = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !valid) throw new HttpError(401, "Invalid email or password");
    setAuthCookie(res, user.id, config);
    res.json({ user: toPublicUser(user) });
  });

  router.post("/logout", (_req, res) => {
    clearAuthCookie(res, config);
    res.status(204).end();
  });

  router.get("/me", requireAuth(config), async (req, res) => {
    const user = await UserModel.findById(req.userId);
    if (!user) {
      clearAuthCookie(res, config);
      throw new HttpError(401, "Not authenticated");
    }
    res.json({ user: toPublicUser(user) });
  });

  return router;
}
