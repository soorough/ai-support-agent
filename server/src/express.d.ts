declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth once the JWT cookie has been verified. */
      userId?: string;
    }
  }
}

export {};
